import { createHash } from 'crypto';
import Redis from 'ioredis';
import { DataSource, type QueryRunner, type QueryResult } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  request as httpRequest,
  type IncomingMessage,
  type ServerResponse,
} from 'http';
import { IntegrationType } from '../../src/integrations/entities/integration.entity';
import {
  CACHE_CLIENT_TOKEN,
  SECURITY_STORE_TOKEN,
} from '../../src/cache/constants/cache.tokens';
import type { ISecurityStore } from '../../src/cache/interfaces/cache.interfaces';
import {
  TOKEN_REVOKER_TOKEN,
  TOKEN_VERIFIER_TOKEN,
  type ITokenRevoker,
  type ITokenVerifier,
} from '../../src/auth';
import { User } from '../../src/users/entities/user.entity';
import { UserSession } from '../../src/auth/entities/user-session.entity';
import { Integration } from '../../src/integrations/entities/integration.entity';
import {
  callbackBarrier,
  callbackFixture,
} from '../harness/inbound-callback.fixture';

describe('D1 actual callback state, non-owner persistence and concurrency', () => {
  let fixture: Awaited<ReturnType<typeof callbackFixture>>;
  let redis: Redis;
  beforeAll(async () => {
    fixture = await callbackFixture();
    redis = new Redis(process.env.TEST_REDIS_URL!, {
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      keyPrefix: fixture.app.get<Redis>(CACHE_CLIENT_TOKEN).options.keyPrefix,
    });
    await redis.connect();
    await redis.client('SETNAME', 'd1-integration-observer');
  });
  afterAll(async () => {
    if (redis?.status === 'ready') await redis.quit();
    else redis?.disconnect();
    await fixture?.close('INT');
  });
  const callback = (flow: Awaited<ReturnType<typeof fixture.oauth>>) =>
    fixture
      .http()
      .get(flow.callback)
      .query({ code: flow.code, state: flow.state })
      .set('Cookie', flow.cookie);
  const stateKey = (state: string) =>
    'inbound_callback:state:' +
    createHash('sha256').update(state).digest('hex');

  it('executes with the actual separated non-owner runtime and unchanged RLS catalog', async () => {
    const [role] = await fixture.app
      .get(DataSource)
      .query<
        Array<{ current_user: string; session_user: string }>
      >('SELECT current_user,session_user');
    const [policies] = await fixture.app
      .get(DataSource)
      .query<Array<{ count: string }>>('SELECT count(*) FROM pg_policy');
    expect(role.current_user).toBe('zenith_c2_app');
    expect(role.session_user).toBe('zenith_c2_app');
    expect(Number(policies.count)).toBe(316);
    fixture.record('runtime-role', {
      ...role,
      policies: Number(policies.count),
    });
  });

  it.each([
    IntegrationType.GITHUB,
    IntegrationType.SLACK,
    IntegrationType.JIRA,
    IntegrationType.GOOGLE_WORKSPACE,
    IntegrationType.MICROSOFT_TEAMS,
  ])(
    'binds supported %s code exchange to current initiation and only its tenant',
    async (provider) => {
      const before = await fixture.counts();
      const flow = await fixture.oauth(provider);
      const response = await callback(flow).expect(302);
      const after = await fixture.counts();
      expect(after[0].integrations).toBe(before[0].integrations + 1);
      expect(after[1].integrations).toBe(before[1].integrations);
      const redirect = new URL(String(response.headers.location));
      expect(redirect.origin).toBe(new URL(process.env.FRONTEND_URL!).origin);
      expect(redirect.searchParams.get('success')).toBe('true');
      expect([...redirect.searchParams.keys()]).toEqual([
        'success',
        'id',
        'type',
      ]);
      expect(await redis.exists(stateKey(flow.state))).toBe(0);
      fixture.record('own-oauth-' + provider, {
        status: response.status,
        before,
        after,
        pkce: !!flow.grant.challenge,
        noBearerOnCallback: true,
      });
    },
  );

  it('real competing callbacks consume once and create only one integration', async () => {
    const flow = await fixture.oauth();
    const before = await fixture.counts(),
      exchanges = fixture.recorder.counters.exchanges;
    const barrier = callbackBarrier();
    fixture.recorder.hooks.exchange = barrier.wait;
    const operations = [
      callback(flow).then((r) => r),
      callback(flow).then((r) => r),
    ];
    try {
      await barrier.entered;
      expect(await redis.exists(stateKey(flow.state))).toBe(0);
      barrier.release();
      const responses = await Promise.all(operations);
      expect(responses.map((r) => r.status).sort()).toEqual([302, 401]);
      const after = await fixture.counts();
      expect(after[0].integrations).toBe(before[0].integrations + 1);
      expect(after[1].integrations).toBe(before[1].integrations);
      expect(fixture.recorder.counters.exchanges - exchanges).toBe(1);
      fixture.record('parallel-opaque-state', {
        statuses: responses.map((r) => r.status),
        before,
        after,
        exchanges: 1,
        order: [
          'two HTTP callbacks begun',
          'one atomic receipt removed',
          'winner exchange held',
          'winner resumed',
          'one persisted integration',
        ],
      });
    } finally {
      barrier.release();
      delete fixture.recorder.hooks.exchange;
    }
  });

  it.each(['expired', 'missing', 'corrupt', 'no-ttl'])(
    'refuses actual Redis %s state with zero exchange or mutation',
    async (kind) => {
      const flow = await fixture.oauth();
      const key = stateKey(flow.state);
      if (kind === 'missing') await redis.del(key);
      else if (kind === 'corrupt') await redis.set(key, 'not-json', 'EX', 60);
      else if (kind === 'no-ttl') await redis.persist(key);
      else {
        const value = JSON.parse((await redis.get(key))!) as Record<
          string,
          unknown
        >;
        value.issuedAt = Date.now() - 60_000;
        value.expiresAt = Date.now() - 1;
        await redis.set(key, JSON.stringify(value), 'EX', 60);
      }
      const before = await fixture.counts(),
        exchanges = fixture.recorder.counters.exchanges;
      const response = await callback(flow);
      expect(response.status).toBe(
        kind === 'corrupt' || kind === 'no-ttl' ? 503 : 401,
      );
      expect(fixture.recorder.counters.exchanges).toBe(exchanges);
      expect(await fixture.counts()).toEqual(before);
      fixture.record('actual-state-' + kind, {
        status: response.status,
        exchanges: 0,
        before,
        after: await fixture.counts(),
      });
    },
  );

  it('uses the actual strict one-use store and acknowledges an atomic replay miss', async () => {
    const store = fixture.app.get<ISecurityStore>(SECURITY_STORE_TOKEN);
    const key = 'outage-probe';
    await store.set(
      key,
      { value: 'owned' },
      { namespace: 'inbound_callback', ttl: 60 },
    );
    // A separate real connection proves the exact server receipt before consumption.
    expect(await redis.get('inbound_callback:' + key)).not.toBeNull();
    expect(await store.consume(key, { namespace: 'inbound_callback' })).toEqual(
      { value: 'owned' },
    );
    expect(
      await store.consume(key, { namespace: 'inbound_callback' }),
    ).toBeNull();
    fixture.record('real-store-consume-and-miss', {
      consumed: true,
      replay: null,
    });
  });

  it.each(['inactive', 'role-removed', 'organization-reassigned'])(
    'revalidates initiating actor %s after code preparation and before persistence',
    async (kind) => {
      const flow = await fixture.oauth();
      const before = await fixture.counts();
      const barrier = callbackBarrier();
      fixture.recorder.hooks.exchange = barrier.wait;
      const pending = callback(flow).then((r) => r);
      try {
        await barrier.entered;
        const change =
          kind === 'inactive'
            ? { isActive: false }
            : kind === 'role-removed'
              ? { isSuperAdmin: false }
              : { organizationId: fixture.f.foreign.organization.id };
        await fixture.f.db
          .getRepository(User)
          .update(fixture.f.admin.user.id, change);
        barrier.release();
        const response = await pending;
        expect([401, 403]).toContain(response.status);
        await fixture.f.db.getRepository(User).update(fixture.f.admin.user.id, {
          isActive: true,
          isSuperAdmin: true,
          organizationId: fixture.f.lead.organization.id,
        });
        expect(await fixture.counts()).toEqual(before);
        fixture.record('committed-actor-' + kind, {
          status: response.status,
          before,
          after: await fixture.counts(),
          order: [
            'receipt consumed',
            'code exchange held',
            'identity change committed by fixture owner',
            'exchange resumed',
            'current authority rejected',
            'no integration write',
          ],
        });
      } finally {
        barrier.release();
        delete fixture.recorder.hooks.exchange;
        await fixture.f.db.getRepository(User).update(fixture.f.admin.user.id, {
          isActive: true,
          isSuperAdmin: true,
          organizationId: fixture.f.lead.organization.id,
        });
      }
    },
  );

  it('retains B2 JTI revocation and requires a fresh initiation after revocation', async () => {
    const flow = await fixture.oauth();
    const verifier = fixture.app.get<ITokenVerifier>(TOKEN_VERIFIER_TOKEN);
    const claims = await verifier.verifyAccess(fixture.tokens.admin);
    const before = await fixture.counts(),
      exchanges = fixture.recorder.counters.exchanges;
    await fixture.app
      .get<ITokenRevoker>(TOKEN_REVOKER_TOKEN)
      .revoke(claims.jti, claims.exp);
    try {
      await callback(flow).expect(401);
      expect(fixture.recorder.counters.exchanges).toBe(exchanges);
      expect(await fixture.counts()).toEqual(before);
      fixture.record('original-JTI-revoked', {
        status: 401,
        exchanges: 0,
        before,
        after: await fixture.counts(),
      });
    } finally {
      await fixture.app
        .get<ISecurityStore>(SECURITY_STORE_TOKEN)
        .del('blacklist:' + claims.jti, { namespace: 'token_blacklist' });
    }
  });

  it('authenticates actual App user installation before scoped metadata update', async () => {
    const flow = await fixture.installation();
    const before = await fixture.counts();
    const response = await fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .expect(302);
    expect(await fixture.counts()).toEqual(before);
    const [mapping] = await fixture.f.db.query<
      Array<{
        organizationId: string;
        accountLogin: string;
        config: { repositories: string[] };
      }>
    >(
      'SELECT "organizationId","accountLogin",config FROM integrations WHERE id=$1',
      [fixture.mappings[0].id],
    );
    expect(mapping.organizationId).toBe(fixture.f.lead.organization.id);
    expect(mapping.accountLogin).toBe('d1-a');
    expect(mapping.config.repositories).toEqual(['d1-a/repo']);
    fixture.record('own-installation-verified', {
      status: response.status,
      unchangedCounts: true,
      source: 'App user access token installation list and repositories',
      ownsIntendedTenant: true,
    });
  });

  it('refuses a foreign installation selected with an otherwise valid A initiation', async () => {
    const setup = await fixture
      .http()
      .get('/api/integrations/github-app/setup')
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .expect(200);
    const body = setup.body as { data: { installUrl: string } };
    const state = new URL(body.data.installUrl).searchParams.get('state')!;
    const cookie = String(
      (setup.headers['set-cookie'] as unknown as string[])[0],
    ).split(';')[0];
    const before = await fixture.counts();
    await fixture
      .http()
      .get('/api/integrations/github-app/callback')
      .query({ state, installation_id: '902', setup_action: 'install' })
      .set('Cookie', cookie)
      .expect(403);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('foreign-installation-provider-denial', {
      status: 403,
      before,
      after: await fixture.counts(),
    });
  });

  it('fails closed with the actual security-store connection unavailable, then recovers', async () => {
    const flow = await fixture.oauth();
    const client = fixture.app.get<Redis>(CACHE_CLIENT_TOKEN);
    const before = await fixture.counts();
    const exchanges = fixture.recorder.counters.exchanges;
    await new Promise<void>((resolve) => {
      client.once('end', resolve);
      client.disconnect();
    });
    try {
      expect(client.status).toBe('end');
      await expect(
        fixture.app
          .get<ISecurityStore>(SECURITY_STORE_TOKEN)
          .consume(
            'state:' + createHash('sha256').update(flow.state).digest('hex'),
            { namespace: 'inbound_callback' },
          ),
      ).rejects.toThrow('Security state unavailable');
      const response = await callback(flow);
      expect(response.status).toBe(503);
      expect(fixture.recorder.counters.exchanges).toBe(exchanges);
      fixture.record('real-security-connection-outage', {
        socketStatus: client.status,
        status: response.status,
        exchanges: 0,
      });
    } finally {
      await client.connect();
    }
    expect(client.status).toBe('ready');
    expect(await fixture.counts()).toEqual(before);
    await callback(flow).expect(302);
    expect(fixture.recorder.counters.exchanges - exchanges).toBe(1);
  });

  it.each(['password-generation', 'session-expired'])(
    'preserves current B2 %s revocation on a retained callback receipt',
    async (kind) => {
      const flow = await fixture.oauth();
      const claims = await fixture.app
        .get<ITokenVerifier>(TOKEN_VERIFIER_TOKEN)
        .verifyAccess(fixture.tokens.admin);
      const session = await fixture.f.db
        .getRepository(UserSession)
        .findOneByOrFail({ id: claims.sessionId });
      const user = await fixture.f.db
        .getRepository(User)
        .findOneByOrFail({ id: claims.userId });
      const before = await fixture.counts();
      const exchanges = fixture.recorder.counters.exchanges;
      try {
        if (kind === 'password-generation')
          await fixture.f.db
            .getRepository(User)
            .update(user.id, { passwordVersion: user.passwordVersion + 1 });
        else
          await fixture.f.db
            .getRepository(UserSession)
            .update(session.id, { expiresAt: new Date(Date.now() - 1000) });
        await callback(flow).expect(401);
        expect(fixture.recorder.counters.exchanges).toBe(exchanges);
        expect(await fixture.counts()).toEqual(before);
        fixture.record('B2-' + kind, {
          status: 401,
          exchanges: 0,
          unchangedCounts: true,
        });
      } finally {
        await fixture.f.db
          .getRepository(User)
          .update(user.id, { passwordVersion: user.passwordVersion });
        await fixture.f.db
          .getRepository(UserSession)
          .update(session.id, { expiresAt: session.expiresAt });
      }
    },
  );

  it.each(['reject', 'malformed', 'timeout'] as const)(
    'contains a provider %s failure with a consumed receipt and no leaked provider text',
    async (failure) => {
      const flow = await fixture.oauth();
      const before = await fixture.counts();
      fixture.recorder.hooks.failure = failure;
      try {
        const response = await callback(flow);
        expect(response.status).toBe(failure === 'timeout' ? 503 : 400);
        expect(JSON.stringify(response.body)).not.toContain(
          'private-upstream-canary',
        );
        expect(JSON.stringify(response.body)).not.toContain(flow.code);
        expect(await fixture.counts()).toEqual(before);
        expect(await redis.exists(stateKey(flow.state))).toBe(0);
        await callback(flow).expect(401);
        fixture.record('provider-' + failure, {
          status: response.status,
          replay: 401,
          before,
          after: await fixture.counts(),
        });
      } finally {
        delete fixture.recorder.hooks.failure;
      }
    },
  );

  it('denies current redirect configuration changes before code exchange', async () => {
    const flow = await fixture.oauth();
    const config = fixture.app.get(ConfigService);
    const before = await fixture.counts();
    const exchanges = fixture.recorder.counters.exchanges;
    config.set(
      'GITHUB_REDIRECT_URI',
      'https://changed.example.invalid/callback',
    );
    try {
      await callback(flow).expect(401);
      expect(fixture.recorder.counters.exchanges).toBe(exchanges);
      expect(await fixture.counts()).toEqual(before);
    } finally {
      config.set('GITHUB_REDIRECT_URI', flow.grant.callbackUri);
    }
    fixture.record('changed-approved-redirect', {
      status: 401,
      exchanges: 0,
      unchangedCounts: true,
    });
  });

  it('racing installation callbacks cannot remap a tenant or repeat a metadata update', async () => {
    const flow = await fixture.installation();
    const before = await fixture.counts();
    const exchanges = fixture.recorder.counters.exchanges;
    const barrier = callbackBarrier();
    fixture.recorder.hooks.exchange = barrier.wait;
    const call = () =>
      fixture
        .http()
        .get(flow.callback)
        .query({ state: flow.state, code: flow.code })
        .set('Cookie', flow.cookie)
        .then((r) => r);
    const calls = [call(), call()];
    try {
      await barrier.entered;
      expect(await redis.exists(stateKey(flow.state))).toBe(0);
      barrier.release();
      const responses = await Promise.all(calls);
      expect(responses.map((r) => r.status).sort()).toEqual([302, 401]);
      expect(fixture.recorder.counters.exchanges - exchanges).toBe(1);
      expect(await fixture.counts()).toEqual(before);
      const foreign = await fixture.f.db
        .getRepository(Integration)
        .findOneByOrFail({ id: fixture.mappings[1].id });
      expect(foreign.config.repositories).toEqual([]);
      fixture.record('installation-duplicate-race', {
        statuses: responses.map((r) => r.status),
        exchanges: 1,
        foreignMappingUnchanged: true,
        order: [
          'two HTTP installation callbacks',
          'one Redis consume',
          'winner exchange held',
          'winner resumed',
          'one own metadata update',
        ],
      });
    } finally {
      barrier.release();
      delete fixture.recorder.hooks.exchange;
    }
  });

  it('rechecks revocation committed during GitHub provider identity verification', async () => {
    const flow = await fixture.installation();
    const before = await fixture.counts();
    const mappingBefore = await fixture.f.db
      .getRepository(Integration)
      .findOneByOrFail({ id: fixture.mappings[0].id });
    const barrier = callbackBarrier();
    fixture.recorder.hooks.profile = barrier.wait;
    const pending = fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .then((r) => r);
    try {
      await barrier.entered;
      await fixture.f.db
        .getRepository(User)
        .update(fixture.f.admin.user.id, { isSuperAdmin: false });
      barrier.release();
      const response = await pending;
      expect(response.status).toBe(403);
      expect(await fixture.counts()).toEqual(before);
      const after = await fixture.f.db
        .getRepository(Integration)
        .findOneByOrFail({ id: mappingBefore.id });
      expect(after.updatedAt).toEqual(mappingBefore.updatedAt);
      fixture.record('revocation-after-provider-profile', {
        status: response.status,
        unchangedMapping: true,
        order: [
          'state consumed',
          'provider profile held',
          'role removal committed',
          'profile resumed',
          'current creator denied',
          'no save',
        ],
      });
    } finally {
      barrier.release();
      delete fixture.recorder.hooks.profile;
      await fixture.f.db
        .getRepository(User)
        .update(fixture.f.admin.user.id, { isSuperAdmin: true });
    }
  });

  it('an interrupted real HTTP callback burns state without persisting or permitting replay', async () => {
    const flow = await fixture.oauth();
    const before = await fixture.counts();
    const barrier = callbackBarrier();
    fixture.recorder.hooks.exchange = barrier.wait;
    const server = fixture.app.getHttpServer();
    let sawClose!: () => void;
    const closed = new Promise<void>((resolve) => {
      sawClose = resolve;
    });
    const observe = (_request: IncomingMessage, response: ServerResponse) => {
      response.once('close', sawClose);
    };
    server.once('request', observe);
    const url = new URL(flow.grant.callbackUri);
    url.search = new URLSearchParams({
      state: flow.state,
      code: flow.code,
    }).toString();
    const request = httpRequest(url, { headers: { Cookie: flow.cookie } });
    request.on('error', () => undefined);
    request.end();
    try {
      await barrier.entered;
      request.destroy();
      await closed;
      expect(await redis.exists(stateKey(flow.state))).toBe(0);
      barrier.release();
      // Replay reaches Redis only after the consumed request has already lost its scope.
      await callback(flow).expect(401);
      expect(await fixture.counts()).toEqual(before);
      fixture.record('cancelled-registered-http', {
        replay: 401,
        before,
        after: await fixture.counts(),
        order: [
          'code exchange held',
          'client socket destroyed',
          'server response close observed',
          'scope revoked',
          'exchange resumed',
          'no write',
          'replay denied',
        ],
      });
    } finally {
      request.destroy();
      barrier.release();
      delete fixture.recorder.hooks.exchange;
      server.removeListener('request', observe);
    }
  });
  it('denies callbacks while the actual application database pool is closed and recovers without effects', async () => {
    const flow = await fixture.oauth();
    const before = await fixture.counts();
    const exchanges = fixture.recorder.counters.exchanges;
    const db = fixture.app.get(DataSource);
    await db.destroy();
    try {
      expect(db.isInitialized).toBe(false);
      const response = await callback(flow);
      expect(response.status).toBe(503);
      expect(fixture.recorder.counters.exchanges).toBe(exchanges);
      expect(await redis.exists(stateKey(flow.state))).toBe(0);
      fixture.record('actual-application-db-unavailable', {
        status: response.status,
        exchanges: 0,
        consumed: true,
      });
    } finally {
      await db.initialize();
    }
    expect(await fixture.counts()).toEqual(before);
    await callback(flow).expect(401);
  });

  it('refuses a disabled mapping committed while a valid installation proof is prepared', async () => {
    const flow = await fixture.installation();
    const before = await fixture.counts();
    const barrier = callbackBarrier();
    fixture.recorder.hooks.profile = barrier.wait;
    const pending = fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .then((r) => r);
    try {
      await barrier.entered;
      await fixture.f.db
        .getRepository(Integration)
        .update(fixture.mappings[0].id, { isActive: false });
      barrier.release();
      const response = await pending;
      expect(response.status).toBe(403);
      const row = await fixture.f.db
        .getRepository(Integration)
        .findOneByOrFail({ id: fixture.mappings[0].id });
      expect(row.isActive).toBe(false);
      expect(await fixture.counts()).toEqual(before);
      fixture.record('persisted-installation-revoked', {
        status: response.status,
        reactivated: false,
        before,
        after: await fixture.counts(),
        order: [
          'profile verification held',
          'mapping disable committed',
          'profile resumed',
          'current mapping denied',
          'no reactivation',
        ],
      });
    } finally {
      barrier.release();
      delete fixture.recorder.hooks.profile;
      await fixture.f.db
        .getRepository(Integration)
        .update(fixture.mappings[0].id, { isActive: true });
    }
  });

  it('refreshes B only from a legitimate B initiation and its own actual provider proof', async () => {
    const before = await fixture.counts();
    const flow = await fixture.installation(902, fixture.tokens.foreign);
    const response = await fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .expect(302);
    const row = await fixture.f.db
      .getRepository(Integration)
      .findOneByOrFail({ id: fixture.mappings[1].id });
    expect(row.organizationId).toBe(fixture.f.foreign.organization.id);
    expect(row.config.repositories).toEqual(['d1-b/repo']);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('own-B-installation-positive', {
      status: response.status,
      noBearer: true,
      ownMappingOnly: true,
      before,
      after: await fixture.counts(),
    });
  });
  it('cannot reactivate a mapping when an authenticated disable commits before its write lock', async () => {
    const flow = await fixture.installation();
    const db = fixture.app.get(DataSource);
    const original = db.createQueryRunner.bind(
      db,
    ) as typeof db.createQueryRunner;
    const barrier = callbackBarrier();
    let held = false;
    const observation = jest
      .spyOn(db, 'createQueryRunner')
      .mockImplementation(() => {
        const runner = original();
        const query = runner.query.bind(runner) as QueryRunner['query'];
        async function delayedQuery(
          sql: string,
          parameters: unknown[] | undefined,
          structured: true,
        ): Promise<QueryResult<unknown>>;
        async function delayedQuery(
          sql: string,
          parameters?: unknown[],
        ): Promise<unknown>;
        async function delayedQuery(
          sql: string,
          parameters?: unknown[],
          structured?: true,
        ): Promise<unknown> {
          if (
            !held &&
            /FROM "integrations"/i.test(sql) &&
            /FOR UPDATE/i.test(sql) &&
            parameters?.some(
              (value) => value === fixture.mappings[0].id || value === '901',
            )
          ) {
            held = true;
            await barrier.wait();
          }
          const result: unknown = structured
            ? await query(sql, parameters, true)
            : await query(sql, parameters);
          return result;
        }
        runner.query = delayedQuery;
        return runner;
      });
    const pending = fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .then((response) => response);
    try {
      await barrier.entered;
      const disabled = await fixture
        .http()
        .put('/api/integrations/' + fixture.mappings[0].id)
        .set('Authorization', `Bearer ${fixture.tokens.admin}`)
        .send({ isActive: false })
        .expect(200);
      expect(disabled.status).toBe(200);
      const committed = await fixture.f.db
        .getRepository(Integration)
        .findOneByOrFail({ id: fixture.mappings[0].id });
      expect(committed.isActive).toBe(false);
      barrier.release();
      const response = await pending;
      const after = await fixture.f.db
        .getRepository(Integration)
        .findOneByOrFail({ id: committed.id });
      expect(response.status).toBe(403);
      expect(after.isActive).toBe(false);
      expect(after.config).toEqual(committed.config);
      fixture.record('committed-disable-before-callback-lock', {
        status: response.status,
        disableStatus: disabled.status,
        finalActive: after.isActive,
        metadataUnchanged: true,
        order: [
          'actual callback mapping lock statement held before delegation',
          'real authenticated HTTP disable committed',
          'disabled after-state observed',
          'callback lock resumed',
          'inactive mapping denied',
          'no save or reactivation',
        ],
      });
    } finally {
      barrier.release();
      await pending;
      observation.mockRestore();
      await fixture.f.db
        .getRepository(Integration)
        .update(fixture.mappings[0].id, { isActive: true });
    }
  });
});

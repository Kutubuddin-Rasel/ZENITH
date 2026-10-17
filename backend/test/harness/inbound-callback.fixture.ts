import {
  randomBytes,
  createHash,
  generateKeyPairSync,
  randomUUID,
} from 'crypto';
import { createServer } from 'net';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { createApplication, withTenantScope, login } from './application';
import { targetFixture } from './target-authorization.fixture';
import { closeSetupDatabase } from './setup-database';
import {
  Integration,
  IntegrationType,
} from '../../src/integrations/entities/integration.entity';
import { User } from '../../src/users/entities/user.entity';

export interface SyntheticGrant {
  provider: IntegrationType;
  clientId: string;
  callbackUri: string;
  challenge?: string;
  installationId?: number;
}

/** Transport only: real guards, credentials, state, DB and SDK verification remain registered. */
export function providerRecorder() {
  const original = global.fetch;
  const codes = new Map<string, SyntheticGrant>();
  const tokens = new Map<string, SyntheticGrant>();
  const counters = {
    exchanges: 0,
    installationReads: 0,
    repositoryReads: 0,
    profileReads: 0,
    externalCalls: 0,
  };
  const hooks: {
    exchange?: () => Promise<void>;
    profile?: () => Promise<void>;
    failure?: 'reject' | 'malformed' | 'timeout';
  } = {};
  const json = (value: unknown, status = 200) =>
    new Response(JSON.stringify(value), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  global.fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const provider =
      url.hostname === 'github.com'
        ? IntegrationType.GITHUB
        : url.hostname === 'slack.com'
          ? IntegrationType.SLACK
          : url.hostname === 'auth.atlassian.com'
            ? IntegrationType.JIRA
            : url.hostname === 'oauth2.googleapis.com'
              ? IntegrationType.GOOGLE_WORKSPACE
              : url.hostname === 'login.microsoftonline.com'
                ? IntegrationType.MICROSOFT_TEAMS
                : undefined;
    if (init?.method === 'POST' && provider) {
      counters.exchanges++;
      await hooks.exchange?.();
      if (hooks.failure === 'timeout')
        throw new Error('Synthetic private upstream transport canary');
      if (hooks.failure === 'reject')
        return json({ error: 'private-upstream-canary' }, 400);
      if (hooks.failure === 'malformed')
        return json({ error: 'private-upstream-canary' });
      if (typeof init.body !== 'string')
        throw new Error('Synthetic exchange body is missing');
      const fields: Record<string, unknown> =
        new Headers(init.headers).get('Content-Type') === 'application/json'
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : Object.fromEntries(new URLSearchParams(init.body));
      const grant = codes.get(String(fields.code));
      if (
        !grant ||
        grant.provider !== provider ||
        fields.client_id !== grant.clientId ||
        fields.redirect_uri !== grant.callbackUri
      )
        return json({ error: 'invalid_grant' }, 400);
      if (
        grant.challenge &&
        (typeof fields.code_verifier !== 'string' ||
          createHash('sha256')
            .update(fields.code_verifier)
            .digest('base64url') !== grant.challenge)
      )
        return json({ error: 'invalid_grant' }, 400);
      codes.delete(String(fields.code));
      const token = randomBytes(32).toString('base64url');
      tokens.set(token, grant);
      return json({
        access_token: token,
        token_type: 'bearer',
        expires_in: 3600,
        scope: 'repo',
      });
    }
    if (url.hostname === 'api.github.com') {
      const bearer = new Headers(init?.headers)
        .get('Authorization')
        ?.replace(/^Bearer /, '');
      const grant = bearer ? tokens.get(bearer) : undefined;
      if (!grant?.installationId) return json({}, 403);
      const id = grant.installationId;
      const owner = id === 901 ? 'd1-a' : 'd1-b';
      if (url.pathname === '/user/installations') {
        counters.installationReads++;
        return json({
          total_count: 1,
          installations: [
            {
              id,
              app_id: 431,
              suspended_at: null,
              account: { id: id + 1000, login: owner, type: 'Organization' },
              repository_selection: 'selected',
              permissions: { contents: 'read' },
              events: ['push', 'issues'],
            },
          ],
        });
      }
      if (url.pathname === `/user/installations/${id}/repositories`) {
        counters.repositoryReads++;
        return json({
          total_count: 1,
          repositories: [
            {
              id: id + 2000,
              name: 'repo',
              full_name: `${owner}/repo`,
              private: true,
            },
          ],
        });
      }
      if (url.pathname === '/user') {
        counters.profileReads++;
        await hooks.profile?.();
        return json({ id: id + 3000, login: `user-${owner}` });
      }
      return json({}, 403);
    }
    throw new Error(
      'Unexpected outbound transport; no external request was sent',
    );
  };
  return {
    counters,
    hooks,
    code(grant: SyntheticGrant) {
      const code = randomBytes(24).toString('base64url');
      codes.set(code, grant);
      return code;
    },
    restore() {
      global.fetch = original;
    },
  };
}

export function callbackBarrier() {
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>((resolve) => {
    enter = resolve;
  });
  const resumed = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    entered,
    release,
    wait: async () => {
      enter();
      await resumed;
    },
  };
}

export async function callbackFixture() {
  const reserved = createServer();
  await new Promise<void>((resolve) => {
    reserved.listen(0, '127.0.0.1', resolve);
  });
  const address = reserved.address();
  if (!address || typeof address === 'string')
    throw new Error('Owned callback listener unavailable');
  const port = address.port;
  await new Promise<void>((resolve, reject) => {
    reserved.close((error) => (error ? reject(error) : resolve()));
  });
  process.env.API_BASE_URL = `http://127.0.0.1:${port}`;
  Object.assign(process.env, {
    GITHUB_APP_ID: '431',
    GITHUB_APP_CLIENT_ID: 'synthetic-d1-github-app',
    GITHUB_APP_CLIENT_SECRET: 'synthetic-d1-github-app-secret',
    GITHUB_APP_WEBHOOK_SECRET: 'synthetic-d1-github-webhook-secret',
    STRIPE_WEBHOOK_SECRET: 'whsec_d1_synthetic_only',
  });
  process.env.GITHUB_APP_PRIVATE_KEY = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  }).privateKey;
  const recorder = providerRecorder();
  const app = await createApplication().catch((error: unknown) => {
    recorder.restore();
    throw error;
  });
  try {
    await app.listen(port, '127.0.0.1');
    const f = await targetFixture(app);
    f.foreign.user.isSuperAdmin = true;
    await f.db.getRepository(User).save(f.foreign.user);
    const tokens = {
      admin: await login(app, f.admin),
      foreign: await login(app, f.foreign),
      reader: await login(app, f.viewer),
    };
    const mappings = await f.db.getRepository(Integration).save(
      [f.admin, f.foreign].map((identity, index) => ({
        name: 'Synthetic D1 installation',
        type: IntegrationType.GITHUB,
        organizationId: identity.user.organizationId!,
        installationId: String(index === 0 ? 901 : 902),
        accountLogin: index === 0 ? 'd1-a' : 'd1-b',
        accountType: 'Organization',
        isLegacyOAuth: false,
        isActive: true,
        config: { repositories: [] },
        authConfig: { type: 'oauth' as const, scopes: [] },
      })),
    );
    const http = () => request(app.getHttpServer() as App);
    const counts = async () =>
      Promise.all(
        [f.admin, f.foreign].map((identity) =>
          withTenantScope(app, identity.user, async () => {
            const db = app.get(DataSource);
            const [value] = await db.query<
              Array<{
                role: string;
                integrations: number;
                billing: Record<string, unknown>;
                usageRecords: number;
              }>
            >(
              `SELECT current_user role,
                 (SELECT count(*)::int FROM integrations) integrations,
                 (SELECT jsonb_build_object('subscriptionStatus', "subscriptionStatus",
                   'stripeCustomerId', "stripeCustomerId", 'stripeSubscriptionId', "stripeSubscriptionId",
                   'currentPeriodEnd', "currentPeriodEnd") FROM organizations WHERE id=$1) billing,
                 (SELECT count(*)::int FROM usage_records) "usageRecords"`,
              [identity.user.organizationId],
            );
            expect(value.role).toBe('zenith_c2_app');
            return value;
          }),
        ),
      );
    const oauth = async (
      provider = IntegrationType.GITHUB,
      token = tokens.admin,
    ) => {
      const response = await http()
        .get(`/api/integrations/oauth/${provider}/authorize`)
        .set('Authorization', `Bearer ${token}`)
        .expect(302);
      const url = new URL(String(response.headers.location));
      const cookie = String(
        (response.headers['set-cookie'] as unknown as string[])[0],
      ).split(';')[0];
      const state = url.searchParams.get('state')!;
      const grant: SyntheticGrant = {
        provider,
        clientId: url.searchParams.get('client_id')!,
        callbackUri: url.searchParams.get('redirect_uri')!,
        challenge: url.searchParams.get('code_challenge') ?? undefined,
      };
      return {
        state,
        cookie,
        url,
        grant,
        code: recorder.code(grant),
        callback: new URL(grant.callbackUri).pathname,
      };
    };
    const installation = async (id = 901, token = tokens.admin) => {
      const setup = await http()
        .get('/api/integrations/github-app/setup')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body = setup.body as { data: { installUrl: string } };
      const state = new URL(body.data.installUrl).searchParams.get('state')!;
      const cookie = String(
        (setup.headers['set-cookie'] as unknown as string[])[0],
      ).split(';')[0];
      const response = await http()
        .get('/api/integrations/github-app/callback')
        .query({ state, installation_id: String(id), setup_action: 'install' })
        .set('Cookie', cookie)
        .expect(302);
      const url = new URL(String(response.headers.location));
      const grant: SyntheticGrant = {
        provider: IntegrationType.GITHUB,
        clientId: url.searchParams.get('client_id')!,
        callbackUri: url.searchParams.get('redirect_uri')!,
        challenge: url.searchParams.get('code_challenge')!,
        installationId: token === tokens.foreign ? 902 : 901,
      };
      return {
        state: url.searchParams.get('state')!,
        cookie,
        code: recorder.code(grant),
        callback: new URL(grant.callbackUri).pathname,
        grant,
        initialState: state,
      };
    };
    const records: Array<Record<string, unknown>> = [];
    return {
      app,
      f,
      tokens,
      mappings,
      recorder,
      http,
      oauth,
      installation,
      counts,
      records,
      record(name: string, values: Record<string, unknown>) {
        records.push({ name, ...values });
      },
      async close(label: string) {
        try {
          expect(recorder.counters.externalCalls).toBe(0);
          if (process.env.ZENITH_EVIDENCE_DIR)
            writeFileSync(
              join(
                process.env.ZENITH_EVIDENCE_DIR,
                `D1_${label}_${process.env.CACHE_KEY_PREFIX?.replace(/[^a-zA-Z0-9]/g, '_') || randomUUID()}.json`,
              ),
              JSON.stringify(
                {
                  cases: records,
                  counters: recorder.counters,
                  origin: `http://127.0.0.1:${port}`,
                  role: 'zenith_c2_app',
                },
                null,
                2,
              ) + '\n',
              { flag: 'wx' },
            );
        } finally {
          recorder.restore();
          await closeSetupDatabase(app);
          await app.close();
        }
      },
    };
  } catch (error) {
    recorder.restore();
    await closeSetupDatabase(app);
    await app.close();
    throw error;
  }
}

import { createHmac, randomUUID } from 'crypto';
import Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import { gzipSync } from 'zlib';
import { IntegrationType } from '../../src/integrations/entities/integration.entity';
import { callbackFixture } from '../harness/inbound-callback.fixture';

describe('D1 inbound callback authenticity (registered AppModule HTTP)', () => {
  let fixture: Awaited<ReturnType<typeof callbackFixture>>;
  beforeAll(async () => {
    fixture = await callbackFixture();
  });
  afterAll(async () => {
    await fixture?.close('HTTP');
  });
  const githubBody = () =>
    `{ "zen":"Synthetic ${randomUUID()}", "hook":{"app_id":431} }`;
  const githubSignature = (
    body: string,
    secret = 'synthetic-d1-github-webhook-secret',
  ) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
  const github = (
    body: string,
    signature?: string,
    event = 'ping',
    delivery = randomUUID(),
  ) => {
    const call = fixture
      .http()
      .post('/api/integrations/github-app/webhook')
      .set('Content-Type', 'application/json')
      .set('x-github-event', event)
      .set('x-github-delivery', delivery);
    return signature === undefined
      ? call.send(body)
      : call.set('x-hub-signature-256', signature).send(body);
  };

  it('keeps unrelated integration endpoints protected and denies ordinary-reader initiation', async () => {
    await fixture.http().get('/api/integrations').expect(401);
    await fixture
      .http()
      .get('/api/integrations/oauth/github/authorize')
      .set('Authorization', `Bearer ${fixture.tokens.reader}`)
      .expect(403);
    await fixture
      .http()
      .get('/api/integrations/github-app/setup')
      .set('Authorization', `Bearer ${fixture.tokens.reader}`)
      .expect(403);
    fixture.record('auth-purpose-and-current-creator', {
      unauthenticated: 401,
      ordinaryReader: 403,
    });
  });

  it.each([
    'missing-proof',
    'forged-state',
    'wrong-provider',
    'other-browser',
    'foreign-browser',
  ])(
    'refuses %s with zero provider exchanges or tenant mutation',
    async (kind) => {
      const own = await fixture.oauth();
      const other =
        kind === 'other-browser'
          ? await fixture.oauth()
          : kind === 'foreign-browser'
            ? await fixture.oauth(
                IntegrationType.GITHUB,
                fixture.tokens.foreign,
              )
            : undefined;
      const before = await fixture.counts(),
        exchanges = fixture.recorder.counters.exchanges;
      const route =
        kind === 'wrong-provider'
          ? '/api/integrations/oauth/slack/callback'
          : own.callback;
      let call = fixture
        .http()
        .get(route)
        .query({
          state: kind === 'forged-state' ? 'a'.repeat(64) : own.state,
          code: own.code,
        });
      if (kind !== 'missing-proof')
        call = call.set('Cookie', other?.cookie || own.cookie);
      await call.expect(401);
      expect(fixture.recorder.counters.exchanges).toBe(exchanges);
      expect(await fixture.counts()).toEqual(before);
      fixture.record('denied-' + kind, {
        status: 401,
        exchanges: 0,
        before,
        after: await fixture.counts(),
      });
    },
  );

  it('rejects an attacker redirect or tenant/actor claim before any linking', async () => {
    const before = await fixture.counts();
    await fixture
      .http()
      .get('/api/integrations/oauth/github/authorize')
      .query({ redirect_uri: 'https://example.invalid/collect' })
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .expect(400);
    const flow = await fixture.oauth();
    await fixture
      .http()
      .get(flow.callback)
      .query({
        state: flow.state,
        code: flow.code,
        organizationId: fixture.f.foreign.organization.id,
      })
      .set('Cookie', flow.cookie)
      .expect(400);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('untrusted-routing-input', {
      initiate: 400,
      callbackTenantClaim: 400,
    });
  });

  it('constructs configured redirects regardless of untrusted Host or forwarding headers', async () => {
    const response = await fixture
      .http()
      .get('/api/integrations/oauth/github/authorize')
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .set('Host', 'attacker.example.invalid')
      .set('X-Forwarded-Host', 'attacker.example.invalid')
      .set('X-Forwarded-Proto', 'https')
      .expect(302);
    const callback = new URL(
      new URL(String(response.headers.location)).searchParams.get(
        'redirect_uri',
      )!,
    );
    expect(callback.origin).toBe(process.env.API_BASE_URL);
    expect(callback.hostname).toBe('127.0.0.1');
    fixture.record('configured-redirect-host', {
      status: 302,
      usesOwnedConfiguredOrigin: true,
    });
  });

  it('rejects missing installation state without claiming connected', async () => {
    const response = await fixture
      .http()
      .get('/api/integrations/github-app/callback')
      .query({ installation_id: '901', setup_action: 'install' })
      .expect(400);
    expect(response.headers.location).toBeUndefined();
    fixture.record('no-installation-initiation', {
      status: 400,
      connectedRedirect: false,
    });
  });

  it('rejects a changed installation after legitimate one-time provider authorization', async () => {
    const flow = await fixture.installation();
    const before = await fixture.counts(),
      exchanges = fixture.recorder.counters.exchanges;
    await fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code, installation_id: '902' })
      .set('Cookie', flow.cookie)
      .expect(401);
    expect(fixture.recorder.counters.exchanges).toBe(exchanges);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('changed-installation-id', {
      status: 401,
      exchanges: 0,
      before,
      after: await fixture.counts(),
    });
  });

  it('verifies a legitimate exact-byte ping without JWT and recognizes a repeated digest/delivery', async () => {
    const raw = githubBody(),
      signature = githubSignature(raw),
      delivery = randomUUID();
    const first = await github(raw, signature, 'ping', delivery).expect(200);
    const second = await github(raw, signature, 'ping', delivery).expect(200);
    expect(first.body).toMatchObject({
      data: {
        processed: false,
        duplicate: false,
        reason: 'authenticated_ping',
      },
    });
    expect(second.body).toMatchObject({
      data: { processed: false, duplicate: true },
    });
    const changedHeader = await github(
      raw,
      signature,
      'ping',
      randomUUID(),
    ).expect(200);
    expect(changedHeader.body).toMatchObject({ data: { duplicate: true } });
    fixture.record('signed-ping-positive-and-replay', {
      statuses: [200, 200, 200],
      authenticatedOnly: true,
      noBusinessDispatch: true,
      changedUnsignedDeliveryStillDuplicate: true,
    });
  });

  it.each([
    'missing',
    'malformed',
    'wrong-secret',
    'wrong-bytes',
    'altered-body',
  ])('denies GitHub %s signatures with zero mutation', async (kind) => {
    const raw = githubBody();
    const signature =
      kind === 'missing'
        ? undefined
        : kind === 'malformed'
          ? 'sha256=short'
          : kind === 'wrong-secret'
            ? githubSignature(raw, 'synthetic-other')
            : githubSignature(raw);
    const body =
      kind === 'wrong-bytes'
        ? raw + ' '
        : kind === 'altered-body'
          ? raw.replace('Synthetic', 'Altered')
          : raw;
    const before = await fixture.counts();
    await github(body, signature).expect(401);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('github-signature-' + kind, {
      status: 401,
      before,
      after: await fixture.counts(),
    });
  });

  it('rejects a signed wrong App source and unsupported event declaration', async () => {
    const before = await fixture.counts();
    const wrong = githubBody().replace('431', '432');
    await github(wrong, githubSignature(wrong)).expect(400);
    const raw = githubBody();
    await github(raw, githubSignature(raw), 'unregistered-event').expect(400);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('signed-source-mismatch', {
      wrongApp: 400,
      wrongEvent: 400,
    });
  });

  it('authenticates but contains a signed business event before global/tenant dispatch', async () => {
    const raw =
      '{"action":"deleted","installation":{"id":902},"organizationId":"untrusted"}';
    const before = await fixture.counts();
    const response = await github(
      raw,
      githubSignature(raw),
      'installation',
    ).expect(501);
    expect((response.body as { message: string }).message).toContain(
      'GITHUB_CALLBACK_UNAVAILABLE',
    );
    expect(await fixture.counts()).toEqual(before);
    fixture.record('signed-account-event-contained', {
      status: 501,
      before,
      after: await fixture.counts(),
      protectedDispatches: 0,
    });
  });

  it('preserves explicit protected legacy ingress without unauthenticated mutation aliases', async () => {
    const routes = [
      'github/webhook',
      'slack/webhook',
      'slack/command',
      'slack/interactivity',
      'jira/webhook',
      'trello/webhook',
    ];
    const before = await fixture.counts();
    for (const route of routes) {
      await fixture
        .http()
        .post('/api/integrations/' + route)
        .send({})
        .expect(401);
      await fixture
        .http()
        .post('/api/integrations/' + route)
        .set('Authorization', `Bearer ${fixture.tokens.admin}`)
        .send({})
        .expect(501);
    }
    expect(await fixture.counts()).toEqual(before);
    fixture.record('legacy-provider-ingress', {
      routes,
      withoutJWT: 401,
      withJWT: 501,
      protectedDispatches: 0,
    });
  });

  const stripeBody = () =>
    `{ "id":"evt_${randomUUID().replace(/-/g, '')}", "object":"event", "type":"checkout.session.completed", "data":{"object":{"customer":"cus_synthetic"}} }`;
  const stripe = (
    body: string,
    signature?: string,
    type = 'application/json',
    path = '/billing/webhook/stripe',
  ) => {
    const call = fixture.http().post(path).set('Content-Type', type);
    return signature
      ? call.set('stripe-signature', signature).send(body)
      : call.send(body);
  };
  const stripeSignature = (
    raw: string,
    timestamp = Math.floor(Date.now() / 1000),
    secret = 'whsec_d1_synthetic_only',
  ) =>
    Stripe.webhooks.generateTestHeaderString({
      payload: raw,
      timestamp,
      secret,
    });

  it('verifies canonical original Stripe bytes and truthfully refuses unapproved billing acceptance', async () => {
    const raw = stripeBody(),
      before = await fixture.counts();
    const response = await stripe(raw, stripeSignature(raw)).expect(501);
    const body = response.body as { message: string };
    expect(body.message).toContain('BILLING_CALLBACK_UNAVAILABLE');
    expect(await fixture.counts()).toEqual(before);
    fixture.record('canonical-Stripe-authenticated-contained', {
      status: 501,
      noBearerRequired: true,
      financialEffects: 0,
    });
  });

  it.each([
    'missing',
    'wrong-secret',
    'altered-bytes',
    'reserialized',
    'stale',
    'future',
    'malformed-time',
    'wrong-content-type',
  ])('rejects canonical Stripe %s before effects', async (kind) => {
    const before = await fixture.counts();
    const raw = stripeBody();
    const signature =
      kind === 'missing'
        ? undefined
        : kind === 'wrong-secret'
          ? stripeSignature(raw, undefined, 'whsec_other')
          : kind === 'stale'
            ? stripeSignature(raw, Math.floor(Date.now() / 1000) - 301)
            : kind === 'future'
              ? stripeSignature(raw, Math.floor(Date.now() / 1000) + 301)
              : kind === 'malformed-time'
                ? stripeSignature(raw).replace(/t=\d+/, 't=NaN')
                : stripeSignature(raw);
    const body =
      kind === 'altered-bytes'
        ? raw + ' '
        : kind === 'reserialized'
          ? JSON.stringify(JSON.parse(raw) as unknown)
          : raw;
    await stripe(
      body,
      signature,
      kind === 'wrong-content-type' ? 'text/plain' : 'application/json',
    ).expect(400);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('Stripe-' + kind, { status: 400, financialEffects: 0 });
  });

  it('leaves the old and incorrectly prefixed Stripe routes unavailable', async () => {
    const before = await fixture.counts();
    const raw = stripeBody(),
      signature = stripeSignature(raw);
    await stripe(
      raw,
      signature,
      'application/json',
      '/organizations/webhook/stripe',
    ).expect(404);
    expect(await fixture.counts()).toEqual(before);
    await stripe(
      raw,
      signature,
      'application/json',
      '/api/billing/webhook/stripe',
    ).expect(404);
    fixture.record('Stripe-legacy-and-wrong-path', {
      statuses: [404, 404],
      financialEffects: 0,
    });
  });

  it('keeps the registered legacy billing path authenticated and explicitly contained', async () => {
    const raw = stripeBody(),
      signature = stripeSignature(raw);
    const before = await fixture.counts();
    await stripe(raw, signature, 'application/json', '/billing/webhook').expect(
      401,
    );
    const response = await stripe(
      raw,
      signature,
      'application/json',
      '/billing/webhook',
    )
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .expect(501);
    expect((response.body as { message: string }).message).toContain(
      'BILLING_CALLBACK_UNAVAILABLE',
    );
    expect(await fixture.counts()).toEqual(before);
    fixture.record('registered-legacy-billing', {
      withoutJWT: 401,
      withJWT: 501,
      financialEffects: 0,
      before,
      after: await fixture.counts(),
    });
  });

  it('rejects oversized raw payloads and malformed JSON before handler effects', async () => {
    const before = await fixture.counts();
    await stripe('x'.repeat(1_048_577), 't=1,v1=' + '0'.repeat(64)).expect(413);
    await github('{', githubSignature('{')).expect(400);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('request-parser-denials', {
      oversize: 413,
      malformedJSON: 400,
      protectedEffects: 0,
    });
  });

  it('does not substitute a supplied foreign bearer for the initiating browser actor', async () => {
    const flow = await fixture.oauth();
    const before = await fixture.counts();
    const exchanges = fixture.recorder.counters.exchanges;
    const response = await fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .set('Authorization', `Bearer ${fixture.tokens.foreign}`)
      .expect(401);
    expect(fixture.recorder.counters.exchanges).toBe(exchanges);
    expect(await fixture.counts()).toEqual(before);
    expect(response.headers.location).toBeUndefined();
    fixture.record('foreign-supplied-bearer', {
      status: response.status,
      before,
      after: await fixture.counts(),
      exchanges: 0,
    });
  });

  it('consumes provider denial once and returns only an approved safe error redirect', async () => {
    const flow = await fixture.oauth();
    const before = await fixture.counts();
    const exchanges = fixture.recorder.counters.exchanges;
    const response = await fixture
      .http()
      .get(flow.callback)
      .query({
        state: flow.state,
        error: 'access_denied',
        error_description: 'private-provider-canary',
      })
      .set('Cookie', flow.cookie)
      .expect(302);
    const url = new URL(String(response.headers.location));
    expect(url.origin).toBe(new URL(process.env.FRONTEND_URL!).origin);
    expect(url.search).toBe('?error=oauth_denied');
    expect(String(response.headers.location)).not.toContain(flow.state);
    expect(fixture.recorder.counters.exchanges).toBe(exchanges);
    expect(await fixture.counts()).toEqual(before);
    await fixture
      .http()
      .get(flow.callback)
      .query({ state: flow.state, code: flow.code })
      .set('Cookie', flow.cookie)
      .expect(401);
    fixture.record('provider-consent-denied', {
      status: 302,
      safeApprovedRedirect: true,
      exchanges: 0,
      replay: 401,
    });
  });

  it.each(['GITHUB_APP_WEBHOOK_SECRET', 'STRIPE_WEBHOOK_SECRET'])(
    'fails unavailable when configured %s is absent',
    async (key) => {
      const config = fixture.app.get(ConfigService);
      const value = config.get<string>(key);
      const before = await fixture.counts();
      config.set(key, '');
      try {
        const raw =
          key === 'STRIPE_WEBHOOK_SECRET' ? stripeBody() : githubBody();
        const response =
          key === 'STRIPE_WEBHOOK_SECRET'
            ? await stripe(raw, stripeSignature(raw))
            : await github(raw, githubSignature(raw));
        expect(response.status).toBe(503);
        expect(await fixture.counts()).toEqual(before);
        fixture.record('missing-configured-' + key, {
          status: response.status,
          before,
          after: await fixture.counts(),
          protectedEffects: 0,
        });
      } finally {
        config.set(key, value);
      }
    },
  );

  it('overlapping identical signed pings have one initial receipt and no business effects', async () => {
    const raw = githubBody(),
      signature = githubSignature(raw),
      delivery = randomUUID();
    const before = await fixture.counts();
    const responses = await Promise.all([
      github(raw, signature, 'ping', delivery),
      github(raw, signature, 'ping', delivery),
    ]);
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const bodies = responses.map(
      (r) => r.body as { data: { duplicate: boolean; processed: boolean } },
    );
    expect(bodies.map((r) => r.data.duplicate).sort()).toEqual([false, true]);
    expect(bodies.every((r) => r.data.processed === false)).toBe(true);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('parallel-signed-ping', {
      statuses: [200, 200],
      firstReceipts: 1,
      businessEffects: 0,
      before,
      after: await fixture.counts(),
    });
  });

  it('rejects compressed signed bodies before any implicit byte transformation', async () => {
    const raw = stripeBody();
    const before = await fixture.counts();
    const response = await fixture
      .http()
      .post('/billing/webhook/stripe')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .set('stripe-signature', stripeSignature(raw))
      .send(gzipSync(raw));
    expect(response.status).toBe(415);
    expect(await fixture.counts()).toEqual(before);
    fixture.record('compressed-original-bytes', {
      status: response.status,
      financialEffects: 0,
    });
  });
});

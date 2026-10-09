import { setupDatabase, closeSetupDatabase } from '../harness/setup-database';
import { ChildProcess, fork } from 'child_process';
import { createHash, randomUUID } from 'crypto';
import { openSync, closeSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import * as request from 'supertest';
import {
  createApplication,
  seedIdentity,
  withTenantScope,
} from '../harness/application';
import { fixtureUrl } from '../harness/dependencies';
import { API_KEY_COMMAND_TOKEN, IApiKeyCommand } from '../../src/api-keys';
import { Project } from '../../src/projects/entities/project.entity';
import { Issue } from '../../src/issues/entities/issue.entity';
import { ApiKey } from '../../src/api-keys/entities/api-key.entity';

type ApiProcess = {
  child: ChildProcess;
  pid: number;
  port: number;
  trustedPort: number;
  configHash: string;
};
const evidence = process.env.ZENITH_EVIDENCE_DIR || tmpdir();
const runId = randomUUID();
const prefix = `b3-two-${runId}:`;
const records: Record<string, unknown>[] = [];
let nextId = 0;
function message(
  child: ChildProcess,
  predicate: (value: Record<string, unknown>) => boolean,
  timeout = 60000,
) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('API fixture IPC timeout'));
    }, timeout);
    const onMessage = (raw: unknown) => {
      if (
        raw &&
        typeof raw === 'object' &&
        predicate(raw as Record<string, unknown>)
      ) {
        cleanup();
        resolve(raw as Record<string, unknown>);
      }
    };
    const onExit = () => {
      cleanup();
      reject(new Error('API fixture exited before reply'));
    };
    function cleanup() {
      clearTimeout(timer);
      child.off('message', onMessage);
      child.off('exit', onExit);
    }
    child.on('message', onMessage);
    child.once('exit', onExit);
  });
}
async function boot(role: string): Promise<ApiProcess> {
  const fd = openSync(join(evidence, `b3-api-${runId}-${role}.log`), 'w');
  const child = fork(join(__dirname, '../harness/admission-api.ts'), [], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      REDIS_COMMAND_TIMEOUT_MS: '150',
      REDIS_KEY_PREFIX: prefix,
    },
    execArgv: [
      '-r',
      require.resolve('ts-node/register/transpile-only'),
      '-r',
      require.resolve('tsconfig-paths/register'),
    ],
    stdio: ['ignore', fd, fd, 'ipc'],
  });
  closeSync(fd);
  const ready = await message(child, (value) => value.event === 'ready');
  const api = {
    child,
    pid: Number(ready.pid),
    port: Number(ready.port),
    trustedPort: Number(ready.trustedPort),
    configHash: String(ready.configHash),
  };
  expect(ready.listeners).toEqual([
    { address: '::1', family: 'IPv6', port: api.port },
    { address: '127.0.0.1', family: 'IPv4', port: api.trustedPort },
  ]);
  records.push({
    gate: 'TWO',
    role,
    pid: api.pid,
    port: api.port,
    trustedPort: api.trustedPort,
    listeners: ready.listeners,
    configHash: api.configHash,
  });
  return api;
}
async function control(
  api: ApiProcess,
  operation: string,
  target: string,
  extra: Record<string, string> = {},
) {
  const id = ++nextId;
  const reply = message(api.child, (value) => value.id === id, 15000);
  api.child.send({ id, operation, target, ...extra });
  const result = await reply;
  if (typeof result.error === 'string') throw new Error(result.error);
  return result;
}
async function stop(api: ApiProcess) {
  const closed = message(api.child, (value) => value.event === 'closed');
  const exited = new Promise<{ code: number | null; signal: string | null }>(
    (resolve) =>
      api.child.once('exit', (code, signal) => resolve({ code, signal })),
  );
  api.child.send({ operation: 'stop' });
  const result = await closed;
  const exit = await exited;
  records.push({ gate: 'teardown', ...result, ...exit });
  expect(result.listenersClosed).toBe(true);
  expect(result.pgClosed).toBe(true);
  expect(['end', 'close']).toContain(result.cacheStatus);
  expect(['end', 'close']).toContain(result.meterStatus);
  expect(exit).toEqual({ code: 0, signal: null });
}

describe('Two independent API processes share authoritative admission state', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let redis: Redis;
  let identity: Awaited<ReturnType<typeof seedIdentity>>;
  let project: Project;
  let issue: Issue;
  let commands: IApiKeyCommand;
  const apis: ApiProcess[] = [];
  beforeAll(async () => {
    app = await createApplication(); // Fixture coordinator, never listens.
    db = await setupDatabase(app);
    identity = await seedIdentity(app);
    project = await db.getRepository(Project).save({
      name: runId,
      key: runId,
      organizationId: identity.organization.id,
    });
    issue = await db.getRepository(Issue).save({
      title: 'Synthetic B3 TWO',
      projectId: project.id,
      reporterId: identity.user.id,
    });
    commands = app.get<IApiKeyCommand>(API_KEY_COMMAND_TOKEN);
    redis = new Redis(fixtureUrl('TEST_REDIS_URL').href);
    await new Promise<void>((resolve) => redis.once('ready', resolve));
    apis.push(await boot('A'));
    apis.push(await boot('B'));
    records.push({
      gate: 'topology',
      coordinator: process.pid,
      listeningApiCount: 2,
      postgres: {
        host: fixtureUrl('TEST_DATABASE_URL').hostname,
        port: fixtureUrl('TEST_DATABASE_URL').port,
        database: fixtureUrl('TEST_DATABASE_URL').pathname,
      },
      apiCommandTimeoutMs: 150,
      redis: {
        host: fixtureUrl('TEST_REDIS_URL').hostname,
        port: fixtureUrl('TEST_REDIS_URL').port,
        db: 0,
        prefix,
      },
      origin: process.env.FRONTEND_URL,
      trustedProxyAddresses: process.env.TRUSTED_PROXIES,
      directUntrusted: '::1',
    });
  }, 120000);
  afterAll(async () => {
    try {
      for (const api of apis) await stop(api);
    } finally {
      await closeSetupDatabase(app);
      await app?.close();
      await redis?.quit();
      writeFileSync(
        join(evidence, `b3-two-conc-${runId}.json`),
        JSON.stringify(records, null, 2),
      );
    }
  }, 120000);
  async function key(allowedIps?: string[]) {
    return withTenantScope(app, identity.user, () =>
      commands.create(
        { userId: identity.user.id, organizationId: identity.organization.id },
        {
          name: 'Synthetic B3 TWO',
          scopes: ['issues:write'],
          projectId: project.id,
          rateLimit: 10,
          allowedIps,
        },
      ),
    );
  }
  const beat = () => ({
    ticketId: issue.id,
    projectId: project.id,
    userId: identity.user.id,
  });
  const http = (index: number, direct = false) =>
    request(
      `http://${direct ? '[::1]' : '127.0.0.1'}:${direct ? apis[index].port : apis[index].trustedPort}`,
    );
  async function windowMinute() {
    const remaining = 60000 - (Date.now() % 60000);
    if (remaining < 10000)
      await new Promise<void>((resolve) => setTimeout(resolve, remaining + 25));
    return Math.floor(Date.now() / 60000);
  }
  async function count(id: string, minute: number) {
    const cacheKey = `${prefix}rate_limit:${id}:${minute}`;
    return {
      key: cacheKey,
      value: Number(await redis.get(cacheKey)),
      ttl: await redis.ttl(cacheKey),
    };
  }
  it('alternating A/B requests consumes one key budget, never two', async () => {
    expect(apis[0].pid).not.toBe(apis[1].pid);
    expect(apis[0].configHash).toBe(apis[1].configHash);
    const issued = await key();
    const minute = await windowMinute();
    const statuses: number[] = [];
    for (let n = 0; n < 11; n++)
      statuses.push(
        (
          await http(n % 2)
            .post('/telemetry/beat')
            .set('X-Forwarded-For', '198.51.100.10')
            .set('x-api-key', issued.plainKey)
            .send(beat())
        ).status,
      );
    const state = await count(issued.apiKey.id, minute);
    records.push({
      gate: 'TWO-budget',
      distribution: 'A B A B A B A B A B A',
      statuses,
      state,
    });
    expect(statuses).toEqual([...Array<number>(10).fill(202), 429]);
    expect(state.value).toBe(11);
    expect(state.ttl).toBeGreaterThan(0);
    expect(state.ttl).toBeLessThanOrEqual(65);
  });
  it('two legitimate keys have independent buckets across both processes', async () => {
    const keys = await Promise.all([key(), key()]);
    const minute = await windowMinute();
    const statuses: number[] = [];
    for (let n = 0; n < 11; n++)
      for (let caller = 0; caller < 2; caller++)
        statuses.push(
          (
            await http((n + caller) % 2)
              .post('/telemetry/beat')
              .set('X-Forwarded-For', `198.51.100.${20 + caller}`)
              .set('x-api-key', keys[caller].plainKey)
              .send(beat())
          ).status,
        );
    const states = await Promise.all(
      keys.map((issued) => count(issued.apiKey.id, minute)),
    );
    records.push({ gate: 'TWO-independent', statuses, states });
    expect(statuses.filter((status) => status === 202)).toHaveLength(20);
    expect(statuses.slice(-2)).toEqual([429, 429]);
    expect(states.map((state) => state.value)).toEqual([11, 11]);
  });
  it('a launch barrier admits exactly ten of twenty competitors over three repetitions', async () => {
    for (let repetition = 0; repetition < 3; repetition++) {
      const issued = await key();
      const minute = await windowMinute();
      let release!: () => void;
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      const competing = Array.from({ length: 20 }, async (_, n) => {
        await barrier;
        return (
          await http(n % 2)
            .post('/telemetry/beat')
            .set('X-Forwarded-For', `198.51.100.${30 + repetition}`)
            .set('x-api-key', issued.plainKey)
            .send(beat())
        ).status;
      });
      release();
      const statuses = await Promise.all(competing);
      const state = await count(issued.apiKey.id, minute);
      records.push({
        gate: 'CONC',
        repetition,
        barrier:
          '20 independent HTTP requests blocked on one release Promise; alternate target PIDs',
        statuses,
        state,
      });
      expect(statuses.filter((status) => status === 202)).toHaveLength(10);
      expect(statuses.filter((status) => status === 429)).toHaveLength(10);
      expect(state.value).toBe(20);
      expect(state.ttl).toBeGreaterThan(0);
      expect(state.ttl).toBeLessThanOrEqual(65);
      expect(Math.floor(Date.now() / 60000)).toBe(minute);
    }
  }, 60000);
  it('direct IPv6 cannot spoof key IP admission; the explicitly trusted IPv4 hop can forward identity', async () => {
    const issued = await key(['203.0.113.77']);
    const direct = await http(0, true)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '203.0.113.77')
      .set('Forwarded', 'for=203.0.113.77')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    const trusted = await http(1)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '203.0.113.77')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    records.push({
      gate: 'proxy-key',
      direct: direct.status,
      trusted: trusted.status,
    });
    expect(direct.status).toBe(403);
    expect(trusted.status).toBe(202);
  });
  it('spoofed direct headers cannot create six login budgets across A/B', async () => {
    const statuses: number[] = [];
    for (let n = 0; n < 6; n++)
      statuses.push(
        (
          await http(n % 2, true)
            .post('/auth/login')
            .set('X-Forwarded-For', `203.0.113.${100 + n}`)
            .set('Forwarded', `for=203.0.113.${100 + n}`)
            .send({})
        ).status,
      );
    const hash = createHash('sha256')
      .update('AuthController-login-default-::1')
      .digest('hex');
    const cacheKey = `${prefix}{${hash}:default}:hits`;
    const state = {
      key: cacheKey,
      value: Number(await redis.get(cacheKey)),
      ttl: await redis.pttl(cacheKey),
    };
    records.push({ gate: 'proxy-global', statuses, state });
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect(state.value).toBe(6);
    expect(state.ttl).toBeGreaterThan(0);
    const trusted = await http(1)
      .post('/auth/login')
      .set('X-Forwarded-For', '203.0.113.100')
      .send({});
    expect(trusted.status).toBe(401);
  });
  it('actual disconnect, command denial and recovery never broaden key admission', async () => {
    const issued = await key();
    await control(apis[0], 'disconnect', 'cache');
    const disconnected = await http(0)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.50')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(disconnected.status).toBe(503);
    await db
      .getRepository(ApiKey)
      .update(issued.apiKey.id, { isActive: false });
    await control(apis[0], 'recover', 'cache');
    const recovered = await http(0)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.50')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(recovered.status).toBe(401);
    const acl = `b3deny${runId.replaceAll('-', '')}`;
    await redis.acl(
      'SETUSER',
      acl,
      'on',
      '>synthetic-b3-only',
      '~*',
      '+get',
      '+ping',
      '+info',
      '+client',
      '+select',
    );
    try {
      await control(apis[1], 'auth', 'meter', {
        username: acl,
        password: 'synthetic-b3-only',
      });
      const response = await http(1).post('/api-keys').send({});
      expect(response.status).toBe(503);
      records.push({
        gate: 'D26-TWO',
        disconnected: disconnected.status,
        afterRecoveryRevoked: recovered.status,
        commandDenied: response.status,
      });
    } finally {
      await control(apis[1], 'auth', 'meter', {
        username: 'default',
        password: decodeURIComponent(fixtureUrl('TEST_REDIS_URL').password),
      });
      await redis.acl('DELUSER', acl);
    }
  });
  it('a real Redis pause produces bounded explicit unavailability, then recovery rereads the key budget', async () => {
    const issued = await key();
    const minute = await windowMinute();
    const initial = await http(0)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.60')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(initial.status).toBe(202);
    await redis.client('PAUSE', 600, 'ALL');
    const start = Date.now();
    const paused = await http(1)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.60')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    const durationMs = Date.now() - start;
    expect(paused.status).toBe(503);
    expect(durationMs).toBeLessThan(2000);
    await redis.ping();
    const recovered = await http(1)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.60')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(recovered.status).toBe(202);
    const state = await count(issued.apiKey.id, minute);
    expect(state.value).toBe(2);
    records.push({
      gate: 'D26-timeout',
      commandTimeoutMs: 150,
      actualPauseMs: 600,
      durationMs,
      initial: initial.status,
      paused: paused.status,
      recovered: recovered.status,
      state,
    });
  });
  it('corrupt persisted key counters cannot become zero or an unlimited budget', async () => {
    const issued = await key();
    const minute = await windowMinute();
    const stateKey = `${prefix}rate_limit:${issued.apiKey.id}:${minute}`;
    for (const corrupted of ['bad', '0', '-1']) {
      await redis.set(stateKey, corrupted, 'EX', 65);
      const response = await http(0)
        .post('/telemetry/beat')
        .set('X-Forwarded-For', '198.51.100.70')
        .set('x-api-key', issued.plainKey)
        .send(beat());
      expect(response.status).toBe(503);
      expect(await redis.get(stateKey)).toBe(corrupted);
      records.push({
        gate: 'D26-corrupt-counter',
        corrupted,
        status: response.status,
      });
    }
    await redis.set(stateKey, '1');
    const immortal = await http(1)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.70')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(immortal.status).toBe(503);
    expect(await redis.ttl(stateKey)).toBe(-1);
    await redis.del(stateKey);
    const recovered = await http(1)
      .post('/telemetry/beat')
      .set('X-Forwarded-For', '198.51.100.70')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(recovered.status).toBe(202);
    records.push({
      gate: 'D26-missing-TTL',
      status: immortal.status,
      recovered: recovered.status,
      state: await count(issued.apiKey.id, minute),
    });
  });
  it('corrupt global counter and block state never reset into allow', async () => {
    const ip = '203.0.113.76';
    const hash = createHash('sha256')
      .update(`AuthController-login-default-${ip}`)
      .digest('hex');
    const hit = `${prefix}{${hash}:default}:hits`;
    const block = `${prefix}{${hash}:default}:blocked`;
    for (const bad of ['bad', '0', '-1']) {
      await redis.set(hit, bad, 'PX', 60000);
      const response = await http(0)
        .post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({});
      expect(response.status).toBe(503);
      expect(await redis.get(hit)).toBe(bad);
      records.push({
        gate: 'D26-corrupt-global',
        kind: 'counter',
        value: bad,
        status: response.status,
      });
    }
    await redis.set(hit, '1');
    const noTtl = await http(1)
      .post('/auth/login')
      .set('X-Forwarded-For', ip)
      .send({});
    expect(noTtl.status).toBe(503);
    await redis.del(hit);
    for (const value of ['0', '1']) {
      await redis.set(block, value);
      const response = await http(1)
        .post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({});
      expect(response.status).toBe(503);
      expect(await redis.get(block)).toBe(value);
      records.push({
        gate: 'D26-corrupt-global',
        kind: 'block with no TTL',
        value,
        status: response.status,
      });
    }
    await redis.del(hit, block);
    const recovered = await http(0)
      .post('/auth/login')
      .set('X-Forwarded-For', ip)
      .send({});
    expect(recovered.status).toBe(401);
  });
});

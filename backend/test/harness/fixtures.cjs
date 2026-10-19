const { spawn, spawnSync } = require('node:child_process');
const {
  mkdtempSync,
  cpSync,
  symlinkSync,
  rmSync,
  mkdirSync,
} = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { randomUUID } = require('node:crypto');
const root = resolve(__dirname, '../..');
const project = `zenith-a3-${randomUUID()}`;
const workspace = mkdtempSync(join(tmpdir(), 'zenith-a3-fixture-'));
const compose = [
  'compose',
  '--env-file',
  '/dev/null',
  '-f',
  join(root, 'test/fixtures/compose.yml'),
  '-p',
  project,
];
let activeChild;
let interrupted = false;
function interrupt() {
  interrupted = true;
  // Child npm/Jest processes belong to this run's process group only.
  if (activeChild) process.kill(-activeChild.pid, 'SIGTERM');
}
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);
function run(command, args, options = {}) {
  if (interrupted) return Promise.reject(new Error('Fixture run interrupted.'));
  console.log(JSON.stringify({ command, args, cwd: workspace }));
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, {
      cwd: workspace,
      stdio: 'inherit',
      detached: true,
      ...options,
    });
    activeChild = child;
    let output = '';
    child.stdout?.on('data', (data) => {
      output += data.toString();
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      activeChild = undefined;
      if (code === 0) resolveRun(output);
      else
        reject(
          new Error(`${command} ${args.join(' ')} exited ${code ?? signal}`),
        );
    });
  });
}
async function main() {
  try {
    if (process.versions.node.split('.')[0] !== '22')
      throw new Error('Use supported Node 22.');
    const selection = process.argv[2] || 'all';
    if (
      !['all', 'integration', 'e2e', '--dependencies-only'].includes(selection)
    )
      throw new Error('Use all|integration|e2e|--dependencies-only');
    // Copy only executable source/config, never ambient .env or provider credentials.
    for (const path of [
      'src',
      'test',
      'package.json',
      'tsconfig.json',
      'tsconfig.build.json',
      'nest-cli.json',
    ])
      cpSync(join(root, path), join(workspace, path), { recursive: true });
    symlinkSync(
      join(root, 'node_modules'),
      join(workspace, 'node_modules'),
      'dir',
    );
    await run('docker', [
      ...compose,
      'up',
      '-d',
      '--wait',
      '--wait-timeout',
      '60',
    ]);
    const port = async (service, number) =>
      (
        await run('docker', [...compose, 'port', service, number], {
          stdio: 'pipe',
        })
      )
        .trim()
        .split(':')
        .pop();
    const pgPort = await port('postgres', '5432');
    const redisPort = await port('redis', '6379');
    const evidence = process.env.ZENITH_EVIDENCE_DIR
      ? join(resolve(process.env.ZENITH_EVIDENCE_DIR), project)
      : join(workspace, 'results');
    mkdirSync(evidence, { recursive: true });
    const env = {
      PATH: process.env.PATH,
      TMPDIR: tmpdir(),
      TZ: 'UTC',
      NODE_ENV: 'test',
      TS_NODE_PROJECT: join(workspace, 'tsconfig.json'),
      CI: 'true',
      TEST_DATABASE_URL: `postgresql://zenith_fixture:synthetic-a3-postgres@127.0.0.1:${pgPort}/zenith_test_a3`,
      TEST_REDIS_URL: `redis://:synthetic-a3-redis@127.0.0.1:${redisPort}/0`,
      DATABASE_HOST: '127.0.0.1',
      DATABASE_PORT: pgPort,
      DATABASE_USER: 'zenith_c2_owner',
      DATABASE_RUNTIME_USER: 'zenith_c2_app',
      DATABASE_RUNTIME_PASS: 'synthetic-c2-app-only',
      DATABASE_PASS: 'synthetic-c2-owner-only',
      DATABASE_NAME: 'zenith_test_a3',
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: redisPort,
      REDIS_PASSWORD: 'synthetic-a3-redis',
      REDIS_DB: '0',
      JWT_SECRET: 'synthetic-a3-access-secret',
      JWT_REFRESH_SECRET: 'synthetic-a3-refresh-secret',
      ENCRYPTION_MASTER_KEY: 'ab'.repeat(32),
      ENCRYPTION_KEY: 'cd'.repeat(32),
      COHERE_API_KEY: 'synthetic-a3-cohere',
      GITHUB_CLIENT_ID: 'synthetic-a3-github',
      GITHUB_CLIENT_SECRET: 'synthetic-a3-oauth-secret',
      STRIPE_SECRET_KEY: 'sk_test_d1_synthetic_only',
      STRIPE_WEBHOOK_SECRET: 'whsec_d1_synthetic_only',
      SLACK_CLIENT_ID: 'synthetic-d1-slack',
      SLACK_CLIENT_SECRET: 'synthetic-d1-slack-secret',
      JIRA_CLIENT_ID: 'synthetic-d1-jira',
      JIRA_CLIENT_SECRET: 'synthetic-d1-jira-secret',
      GOOGLE_CLIENT_ID: 'synthetic-d1-google',
      GOOGLE_CLIENT_SECRET: 'synthetic-d1-google-secret',
      MICROSOFT_CLIENT_ID: 'synthetic-d1-microsoft',
      MICROSOFT_CLIENT_SECRET: 'synthetic-d1-microsoft-secret',
      CLICKHOUSE_HOST: 'http://127.0.0.1:65433',
      FRONTEND_URL: 'http://127.0.0.1:3001',
      TRUSTED_PROXIES: '127.0.0.1/32',
      REDIS_KEY_PREFIX: `${project}:`,
      CACHE_KEY_PREFIX: `${project}:`,
      STORAGE_PROVIDER: 'local',
      API_GRACE_PERIOD_MS: '1',
      ...(process.env.TEST_S3_ENDPOINT
        ? {
            TEST_S3_ENDPOINT: process.env.TEST_S3_ENDPOINT,
            TEST_S3_BUCKET: process.env.TEST_S3_BUCKET,
            TEST_S3_CONTROL: process.env.TEST_S3_CONTROL,
          }
        : {}),
    };
    console.log(
      JSON.stringify({
        project,
        workspace,
        database: 'zenith_test_a3',
        role: 'zenith_fixture',
        pgPort,
        redisPort,
        schema: 'official migration:run only; no synchronize',
        selection,
      }),
    );
    await run('docker', [
      ...compose,
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'zenith_fixture',
      '-d',
      'zenith_test_a3',
      '-c',
      "SELECT version(), current_user, current_database(); SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name='vector';",
    ]);
    await run('docker', [
      ...compose,
      'exec',
      '-T',
      'redis',
      'redis-cli',
      '-a',
      'synthetic-a3-redis',
      'INFO',
      'server',
    ]);
    await run(
      process.execPath,
      ['-r', 'ts-node/register', 'test/harness/check-dependencies.ts'],
      { env },
    );
    if (selection !== '--dependencies-only') {
      await run('npm', ['run', 'test:discovery'], { env });
      await run(
        'npm',
        [
          'run',
          'test:composition',
          '--',
          '--runInBand',
          '--outputFile',
          join(evidence, 'composition.json'),
        ],
        { env },
      );
      // Failure is authoritative: E1 owns CLI/schema repair. Never fabricate schema.
      env.ZENITH_EVIDENCE_DIR = evidence;
      env.ZENITH_TEST_FIXTURE_DATABASE_URL = env.TEST_DATABASE_URL;
      await run(
        process.execPath,
        ['test/harness/tenant-role.cjs', 'bootstrap'],
        { env },
      );
      await run('npm', ['run', 'migration:run'], { env });
      await run(process.execPath, ['test/harness/tenant-role.cjs', 'runtime'], {
        env,
      });
      env.ZENITH_TEST_SETUP_DATABASE_URL = `postgresql://zenith_c2_owner:synthetic-c2-owner-only@127.0.0.1:${pgPort}/zenith_test_a3`;
      env.TEST_DATABASE_URL = `postgresql://zenith_c2_app:synthetic-c2-app-only@127.0.0.1:${pgPort}/zenith_test_a3`;
      env.DATABASE_USER = 'zenith_c2_owner';
      env.DATABASE_PASS = 'synthetic-c2-owner-only';
      for (const group of selection === 'all'
        ? ['integration', 'e2e']
        : [selection])
        await run(
          'npm',
          [
            'run',
            `test:${group}`,
            '--',
            '--runInBand',
            '--outputFile',
            join(evidence, `${group}.json`),
          ],
          { env },
        );
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    // Normal failure and SIGINT/SIGTERM remove only this run's fixture.
    const cleanup = spawnSync(
      'docker',
      [...compose, 'down', '--volumes', '--remove-orphans'],
      { stdio: 'inherit', timeout: 60000 },
    );
    if (cleanup.error || cleanup.status !== 0) {
      console.error('Owned fixture teardown failed.');
      process.exitCode = 1;
    }
    rmSync(workspace, { recursive: true, force: true });
  }
}
void main();

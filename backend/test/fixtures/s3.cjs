// Test-only, externally pinned S3-compatible service. No repository dependency or cloud account.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');
const modulePath = process.env.ZENITH_S3_FIXTURE_PACKAGE;
assert(
  modulePath,
  'Set ZENITH_S3_FIXTURE_PACKAGE to an externally installed s3rver@3.7.1 directory',
);
const pkg = require(join(modulePath, 'package.json'));
assert.equal(pkg.name, 's3rver');
assert.equal(pkg.version, '3.7.1');
const S3rver = require(modulePath);
const root = fs.mkdtempSync(join(tmpdir(), 'zenith-d3-s3-'));
const directory = join(root, 'objects'),
  control = join(root, 'control.json');
fs.mkdirSync(directory, { mode: 0o700 });
const operations = [],
  sockets = new Set();
const app = new S3rver({
  address: '127.0.0.1',
  port: 0,
  directory,
  silent: true,
  allowMismatchedSignatures: false,
  configureBuckets: [{ name: 'd3-private-fixture' }],
});
app.middleware.unshift(async (ctx, next) => {
  if (!/^AWS4-HMAC-SHA256 Credential=S3RVER\//.test(ctx.get('authorization'))) {
    ctx.status = 403;
    ctx.body = 'Forbidden';
  } else {
    const flags = JSON.parse(fs.readFileSync(control, 'utf8'));
    if (
      (flags.failPut && ctx.method === 'PUT') ||
      (flags.failDelete && ctx.method === 'DELETE')
    ) {
      ctx.status = 503;
      ctx.body = 'Fixture operation unavailable';
    } else await next();
  }
  if (operations.length < 10000)
    operations.push({
      method: ctx.method,
      keyHash: createHash('sha256').update(ctx.path).digest('hex'),
      status: ctx.status,
    });
});
(async () => {
  const address = await app.run();
  assert.equal(address.address, '127.0.0.1');
  const endpoint = `http://127.0.0.1:${address.port}`;
  fs.writeFileSync(
    control,
    JSON.stringify({
      fixture: 'zenith-d3-owned-s3',
      endpoint,
      bucket: 'd3-private-fixture',
      pid: process.pid,
    }),
    { flag: 'wx', mode: 0o600 },
  );
  const proof = {
    pid: process.pid,
    root,
    port: address.port,
    endpoint,
    control,
    bucket: 'd3-private-fixture',
    package: 's3rver@3.7.1',
    qualification:
      'Loopback emulator with private admission; production S3, SigV4, CDN and malware efficacy remain unqualified',
  };
  const evidence = process.env.ZENITH_EVIDENCE_DIR;
  if (evidence)
    fs.writeFileSync(
      join(evidence, `S3_OWNED_${process.pid}.json`),
      JSON.stringify(proof, null, 2),
      { flag: 'wx' },
    );
  console.log(
    JSON.stringify({
      ...proof,
      TEST_S3_ENDPOINT: endpoint,
      TEST_S3_BUCKET: proof.bucket,
      TEST_S3_CONTROL: control,
    }),
  );
  app.httpServer.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    for (const socket of sockets) socket.destroy();
    await app.close();
    if (evidence)
      fs.writeFileSync(
        join(evidence, `S3_CLOSED_${process.pid}.json`),
        JSON.stringify({ ...proof, closed: true, operations }, null, 2),
        { flag: 'wx' },
      );
    fs.rmSync(root, { recursive: true });
  };
  process.once('SIGTERM', () => void close());
  process.once('SIGINT', () => void close());
})().catch(async () => {
  try {
    if (app.httpServer) await app.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.error('Owned S3 fixture setup failed');
  process.exitCode = 1;
});

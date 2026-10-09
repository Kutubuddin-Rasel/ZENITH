const fs = require('fs');
const assert = require('node:assert/strict');
const { AsyncLocalStorage } = require('node:async_hooks');
require('reflect-metadata');
require('ts-node').register({ transpileOnly: true, project: 'tsconfig.json' });
const { ConfigService } = require('@nestjs/config');
const { ClsService } = require('nestjs-cls');
const { DataSource } = require('typeorm');
const {
  TenantContext,
} = require('../../src/core/tenant/tenant-context.service.ts');
const {
  TenantDataSource,
} = require('../../src/database/tenant-data-source.ts');
const {
  createDatabaseConfig,
} = require('../../src/database/config/database.config.ts');
const {
  TenantRlsSessionManager,
} = require('../../src/core/tenant/repository/tenant-rls-session.manager.ts');
const cls = new ClsService(new AsyncLocalStorage());
const context = new TenantContext(cls);
const A = 'b11af729-218e-41a6-8a6a-9c38bc751bd7';
const B = '7f06af20-3caa-4e81-879e-0f0cf1a3f089';
const queryLog = [];
const logger = {
  logQuery: (sql, parameters) => queryLog.push({ sql, parameters }),
  logQueryError() {},
  logQuerySlow() {},
  logSchemaBuild() {},
  logMigration() {},
  log() {},
};
const { autoLoadEntities, ...options } = createDatabaseConfig(
  new ConfigService(),
);
const ds = new TenantDataSource(
  {
    ...options,
    replication: undefined,
    extra: { ...options.extra, max: 2, min: 0 },
    logging: ['query'],
    logger,
  },
  context,
);
const records = [];
const scope = (tenant, fn) =>
  cls.run(async () => {
    context.setTenantId(tenant);
    try {
      return await fn();
    } finally {
      context.closeScope();
    }
  });
const sample = async (runner = ds) =>
  (
    await runner.query(
      "SELECT pg_backend_pid() pid, current_setting('app.current_tenant', true) tenant, pg_current_xact_id()::text xid, current_setting('app.scope_xid', true) bound_xid",
    )
  )[0];
async function test(name, fn) {
  try {
    const evidence = await fn();
    records.push({ name, passed: true, evidence });
  } catch (error) {
    records.push({
      name,
      passed: false,
      error: String(error),
      stack: error.stack,
    });
    throw error;
  }
}
async function main() {
  try {
    await ds.initialize();
    await test('runtime role separation', async () => {
      const row = (
        await ds.query(
          'SELECT current_user AS role, r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user',
        )
      )[0];
      assert.equal(row.role, 'zenith_c2_app');
      assert.equal(row.rolsuper, false);
      assert.equal(row.rolbypassrls, false);
      return row;
    });
    await test('missing tenant gets explicit empty local identity', async () => {
      const row = await sample();
      assert.equal(row.tenant, '');
      assert.equal(row.xid, row.bound_xid);
      return row;
    });
    await test('malformed trusted identity refuses before protected SQL', async () => {
      await assert.rejects(
        () => scope('malformed', () => sample()),
        /Invalid database tenant identity/,
      );
    });
    await test('A and B use their trusted scope', async () => {
      const a = await scope(A, () => sample());
      const b = await scope(B, () => sample());
      assert.equal(a.tenant, A);
      assert.equal(b.tenant, B);
      return { a, b };
    });
    await test('nested transaction stays on the outer backend and identity', async () =>
      scope(A, () =>
        ds.transaction(async (manager) => {
          const outer = await sample(manager);
          const inner = await manager.transaction((nested) => sample(nested));
          assert.equal(inner.pid, outer.pid);
          assert.equal(inner.xid, outer.xid);
          assert.equal(inner.tenant, A);
          return { outer, inner };
        }),
      ));
    await test('parallel ORM statements on one runner serialize without scope loss', async () =>
      scope(A, () =>
        ds.transaction(async (manager) => {
          const rows = await Promise.all(
            Array.from({ length: 5 }, () => sample(manager)),
          );
          assert.equal(new Set(rows.map((row) => row.pid)).size, 1);
          assert(
            rows.every((row) => row.tenant === A && row.xid === rows[0].xid),
          );
          return rows;
        }),
      ));
    await test('foreign GUC replacement is rejected in its statement', async () =>
      scope(A, async () => {
        const qr = ds.createQueryRunner();
        await qr.startTransaction();
        try {
          await assert.rejects(
            () =>
              qr.query("SELECT set_config('app.current_tenant', $1, true)", [
                B,
              ]),
            /scope was replaced/,
          );
          await qr.rollbackTransaction();
        } finally {
          await qr.release();
        }
      }));
    await test('CLS replacement and expiry refuse', async () =>
      scope(A, async () => {
        const qr = ds.createQueryRunner();
        await qr.startTransaction();
        try {
          await assert.rejects(
            async () => context.setTenantId(B),
            /cannot be replaced/,
          );
          context.closeScope();
          await assert.rejects(() => sample(qr), /changed or expired/);
          await qr.rollbackTransaction();
        } finally {
          await qr.release();
        }
      }));
    for (const action of ['commit', 'rollback', 'exception'])
      await test(action + ' clears pool identity', async () => {
        let before;
        await scope(A, async () => {
          const qr = ds.createQueryRunner();
          await qr.startTransaction();
          before = await sample(qr);
          try {
            if (action === 'commit') await qr.commitTransaction();
            else if (action === 'rollback') await qr.rollbackTransaction();
            else
              await assert.rejects(
                () => qr.query('SELECT 1/0'),
                /division by zero/,
              );
          } finally {
            await qr.release();
          }
        });
        const qr = ds.createQueryRunner();
        try {
          const client = await qr.connect();
          const result = (
            await client.query(
              "SELECT pg_backend_pid() pid, current_setting('app.current_tenant', true) tenant, current_setting('app.scope_xid', true) xid",
            )
          ).rows[0];
          assert.equal(result.pid, before.pid);
          assert.ok(!result.tenant);
          assert.ok(!result.xid);
          return { before, reused: result };
        } finally {
          await qr.release();
        }
      });
    await test('overlapping scopes use separate physical connections', async () => {
      let aReady;
      const ready = new Promise((r) => (aReady = r));
      let bReady;
      const both = new Promise((r) => (bReady = r));
      const a = scope(A, () =>
        ds.transaction(async (m) => {
          const row = await sample(m);
          aReady();
          await both;
          const after = await sample(m);
          assert.equal(after.tenant, A);
          return row;
        }),
      );
      await ready;
      const b = scope(B, () =>
        ds.transaction(async (m) => {
          const row = await sample(m);
          bReady();
          return row;
        }),
      );
      const rows = await Promise.all([a, b]);
      assert.notEqual(rows[0].pid, rows[1].pid);
      return rows;
    });
    await test('setDbSession requires the actual active manager', async () =>
      scope(A, async () => {
        const helper = new TenantRlsSessionManager(context);
        await assert.rejects(
          () => helper.setDbSession(ds.manager),
          /matching active transaction/,
        );
        const qr = ds.createQueryRunner();
        await qr.startTransaction();
        try {
          const manager = qr.manager;
          await helper.setDbSession(manager);
          const evidence = await sample(qr);
          qr.manager = ds.manager;
          await assert.rejects(
            () => helper.setDbSession(manager),
            /matching active transaction/,
          );
          qr.manager = manager;
          await qr.rollbackTransaction();
          return evidence;
        } finally {
          await qr.release();
        }
      }));
    await test('stream completion and early close release scoped transactions', async () =>
      scope(A, async () => {
        const qr = ds.createQueryRunner();
        const stream = await qr.stream(
          'SELECT generate_series(1, 3) n, pg_backend_pid() pid',
        );
        const rows = [];
        for await (const row of stream) rows.push(row);
        await qr.release();
        assert.equal(rows.length, 3);
        const early = ds.createQueryRunner();
        const stopped = await early.stream(
          'SELECT generate_series(1, 10000) n',
        );
        stopped.destroy();
        await early.release();
        assert.equal(early.isReleased, true);
        return { rows, earlyReleased: early.isReleased };
      }));
    await test('migration owner cannot initialize runtime source', async () => {
      const url = new URL(process.env.ZENITH_TEST_SETUP_DATABASE_URL);
      const owner = new TenantDataSource(
        {
          ...options,
          username: decodeURIComponent(url.username),
          password: decodeURIComponent(url.password),
          replication: undefined,
        },
        context,
      );
      await assert.rejects(
        () => owner.initialize(),
        /Unsafe runtime database role/,
      );
      assert.equal(owner.isInitialized, false);
    });
  } finally {
    if (ds.isInitialized) await ds.destroy();
    const output =
      process.env.ZENITH_EVIDENCE_DIR +
      '/' +
      (process.argv[2] || 'TRANSACTION_SCOPE_R1.json');
    assert.ok(!fs.existsSync(output));
    fs.writeFileSync(
      output,
      JSON.stringify(
        {
          stage: 'C2 real runtime transaction and pool scope',
          records,
          queryLog,
        },
        null,
        2,
      ),
    );
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

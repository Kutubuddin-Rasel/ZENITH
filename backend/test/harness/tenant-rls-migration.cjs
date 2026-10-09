const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Client } = require('pg');
const quote = (s) => '"' + s.replaceAll('"', '""') + '"';
async function capture(url) {
  assert.equal(url.hostname, '127.0.0.1');
  assert(url.pathname.startsWith('/zenith_test_'));
  assert.equal(url.username, 'zenith_fixture', 'Backup/setup observer only');
  const c = new Client({ connectionString: url.href });
  await c.connect();
  try {
    const tables = (
      await c.query(
        "SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname",
      )
    ).rows;
    const rows = {};
    for (const t of tables)
      rows[t.relname] = (
        await c.query(
          'SELECT to_jsonb(t) row FROM public.' +
            quote(t.relname) +
            ' t ORDER BY to_jsonb(t)::text',
        )
      ).rows.map((r) => r.row);
    const constraints = (
      await c.query(
        "SELECT c.relname,f.conname,f.contype,pg_get_constraintdef(f.oid) definition FROM pg_constraint f JOIN pg_class c ON c.oid=f.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.relname,f.conname",
      )
    ).rows;
    const policies = (
      await c.query(
        'SELECT c.relname,p.polname,p.polcmd,p.polpermissive,p.polroles,pg_get_expr(p.polqual,p.polrelid) using_expr,pg_get_expr(p.polwithcheck,p.polrelid) check_expr FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid ORDER BY c.relname,p.polcmd',
      )
    ).rows;
    const functions = (
      await c.query(
        "SELECT p.proname,p.prosecdef,p.proconfig,pg_get_userbyid(p.proowner) owner,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='zenith_rls' ORDER BY p.proname",
      )
    ).rows;
    const sequences = (
      await c.query(
        "SELECT * FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename",
      )
    ).rows;
    return { tables, rows, constraints, policies, functions, sequences };
  } finally {
    await c.end();
  }
}
function preserved(before, after) {
  assert.deepEqual(
    after.constraints,
    before.constraints,
    'PK/FK/unique constraints unchanged',
  );
  assert.deepEqual(
    after.tables.map((t) => [t.relname, t.owner]),
    before.tables.map((t) => [t.relname, t.owner]),
  );
  let rowCount = 0;
  for (const [table, rows] of Object.entries(before.rows)) {
    for (const row of rows) {
      assert(
        after.rows[table].some(
          (candidate) => JSON.stringify(candidate) === JSON.stringify(row),
        ),
        'Preserved row ' + table,
      );
      rowCount++;
    }
    if (
      ![
        'migrations',
        'roles',
        'permissions',
        'role_permissions',
        'project_templates',
      ].includes(table)
    )
      assert.equal(
        after.rows[table].length,
        rows.length,
        'No unexpected rows ' + table,
      );
  }
  assert.equal(after.sequences.length, before.sequences.length);
  for (let i = 0; i < before.sequences.length; i++) {
    const prior = before.sequences[i],
      next = after.sequences[i];
    const { last_value: priorValue, ...priorDefinition } = prior;
    const { last_value: nextValue, ...nextDefinition } = next;
    assert.deepEqual(
      nextDefinition,
      priorDefinition,
      'Sequence definition unchanged',
    );
    assert.equal(
      Number(nextValue),
      Number(priorValue) + (prior.sequencename === 'migrations_id_seq' ? 1 : 0),
      'Sequence values preserved except official ledger insert',
    );
  }
  assert.equal(after.policies.length, 316);
  assert.equal(after.tables.filter((t) => t.relrowsecurity).length, 79);
  assert.equal(after.tables.filter((t) => t.relforcerowsecurity).length, 70);
  assert.deepEqual(
    after.rows.migrations.map((m) => m.name),
    [
      'PreDeploymentBaseline1791072000000',
      'TenantRowLevelSecurity1791504000000',
    ],
  );
  return { preservedRows: rowCount, protectedTables: 79, policies: 316 };
}
module.exports = { capture, preserved };
if (require.main === module)
  (async () => {
    const E = process.env.ZENITH_EVIDENCE_DIR,
      phase = process.argv[2];
    if (phase === 'capture') {
      const data = await capture(
        new URL(process.env.ZENITH_TEST_FIXTURE_DATABASE_URL),
      );
      const target = E + '/' + process.argv[3];
      assert(!fs.existsSync(target));
      fs.writeFileSync(target, JSON.stringify(data, null, 2));
      console.log({
        phase,
        tables: data.tables.length,
        rows: Object.values(data.rows).reduce((n, rs) => n + rs.length, 0),
        policies: data.policies.length,
      });
    } else if (phase === 'compare') {
      const read = (n) => JSON.parse(fs.readFileSync(E + '/' + n, 'utf8'));
      console.log(preserved(read(process.argv[3]), read(process.argv[4])));
    } else
      throw new Error(
        'Use capture artifact.json | compare before.json after.json',
      );
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

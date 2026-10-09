const assert = require('node:assert/strict');
const { Client } = require('pg');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  assert.equal(url.pathname, '/zenith_test_a3');
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    assert.equal(
      (await client.query('SELECT current_database() db')).rows[0].db,
      'zenith_test_a3',
    );
    const existing = await client.query(
      "SELECT rolname FROM pg_roles WHERE rolname='zenith_c1_app'",
    );
    assert.equal(existing.rows.length, 0, 'Use a fresh owned fixture');
    await client.query(
      "CREATE ROLE zenith_c1_app LOGIN PASSWORD 'synthetic-c1-app-only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS",
    );
    await client.query(
      'GRANT CONNECT ON DATABASE zenith_test_a3 TO zenith_c1_app',
    );
    await client.query('GRANT USAGE ON SCHEMA public TO zenith_c1_app');
    await client.query(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zenith_c1_app',
    );
    await client.query(
      'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zenith_c1_app',
    );
    const proof = {
      role: (
        await client.query(
          "SELECT * FROM pg_roles WHERE rolname='zenith_c1_app'",
        )
      ).rows,
      owners: (
        await client.query(
          "SELECT tablename,tableowner FROM pg_tables WHERE schemaname='public'",
        )
      ).rows,
      migrations: (await client.query('SELECT * FROM migrations ORDER BY id'))
        .rows,
    };
    if (process.env.ZENITH_EVIDENCE_DIR)
      writeFileSync(
        join(process.env.ZENITH_EVIDENCE_DIR, 'tenant-role.json'),
        JSON.stringify(proof, null, 2),
      );
  } finally {
    await client.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

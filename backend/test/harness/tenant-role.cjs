const assert = require('node:assert/strict');
const { Client } = require('pg');
const { writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  assert.equal(url.pathname, '/zenith_test_a3');
  assert.equal(
    url.username,
    'zenith_fixture',
    'Setup only, never a runtime certification connection',
  );
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    const phase = process.argv[2] || 'runtime';
    assert(['bootstrap', 'runtime', 'grants'].includes(phase));
    const roles = (
      await client.query(
        "SELECT rolname FROM pg_roles WHERE rolname IN ('zenith_c2_owner','zenith_c2_app')",
      )
    ).rows;
    if (phase === 'bootstrap') {
      assert.equal(roles.length, 0, 'Use a fresh owned fixture');
      // E1 creates pgvector; temporary fixture-only extension authority ends after CLI migration.
      await client.query(
        "CREATE ROLE zenith_c2_owner LOGIN PASSWORD 'synthetic-c2-owner-only' SUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION",
      );
      await client.query(
        'ALTER DATABASE zenith_test_a3 OWNER TO zenith_c2_owner',
      );
    } else {
      assert(roles.some((r) => r.rolname === 'zenith_c2_owner'));
      if (phase === 'runtime') {
        assert(!roles.some((r) => r.rolname === 'zenith_c2_app'));
        await client.query(
          "CREATE ROLE zenith_c2_app LOGIN PASSWORD 'synthetic-c2-app-only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS",
        );
      } else assert(roles.some((r) => r.rolname === 'zenith_c2_app'));
      await client.query('ALTER ROLE zenith_c2_owner NOSUPERUSER NOBYPASSRLS');
      await client.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
      await client.query(
        'GRANT CONNECT ON DATABASE zenith_test_a3 TO zenith_c2_app',
      );
      await client.query('REVOKE TEMP ON DATABASE zenith_test_a3 FROM PUBLIC');
      await client.query(
        'GRANT USAGE ON SCHEMA public, zenith_rls TO zenith_c2_app',
      );
      await client.query(
        'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM zenith_c2_app',
      );
      const tables = (
        await client.query(
          "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
        )
      ).rows;
      assert.equal(tables.length, 84);
      for (const { tablename } of tables) {
        assert(/^[a-z_]+$/.test(tablename));
        const privileges = ['migrations', 'permissions'].includes(tablename)
          ? 'SELECT'
          : 'SELECT, INSERT, UPDATE, DELETE';
        await client.query(
          `GRANT ${privileges} ON public."${tablename}" TO zenith_c2_app`,
        );
      }
      await client.query(
        'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM zenith_c2_app',
      );
      // The accepted schema uses UUID application identities; only the ledger has a sequence.
      const sequences = (
        await client.query(
          "SELECT sequencename FROM pg_sequences WHERE schemaname='public'",
        )
      ).rows;
      assert.deepEqual(
        sequences.map((s) => s.sequencename),
        ['migrations_id_seq'],
      );
      const signatures = [
        'current_tenant()',
        'auth(text)',
        'auth_value()',
        'auth_aux_uuid(integer)',
        'auth_user_matches(uuid,uuid)',
        'auth_api_user(uuid)',
        'auth_api_project(uuid)',
        'auth_api_matches(uuid,uuid,uuid)',
        'attachment_history_parent(text,text)',
        'increment_system_template_usage(uuid)',
        'role_parent(uuid)',
        'issue_parent(uuid)',
        'workflow_parent(uuid)',
        'api_rotated_key(uuid,uuid)',
        'release_parent(text,uuid)',
        'ip_parent(text)',
      ];
      for (const signature of signatures)
        await client.query(
          `GRANT EXECUTE ON FUNCTION zenith_rls.${signature} TO zenith_c2_app`,
        );
      const proof = {
        phase,
        roles: (
          await client.query(
            "SELECT rolname,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolreplication,rolinherit FROM pg_roles WHERE rolname IN ('zenith_c2_owner','zenith_c2_app') ORDER BY rolname",
          )
        ).rows,
        members: (
          await client.query(
            "SELECT * FROM pg_auth_members WHERE member IN (SELECT oid FROM pg_roles WHERE rolname IN ('zenith_c2_owner','zenith_c2_app'))",
          )
        ).rows,
        tables: (
          await client.query(
            "SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname",
          )
        ).rows,
        grants: (
          await client.query(
            "SELECT table_name,privilege_type FROM information_schema.role_table_grants WHERE grantee='zenith_c2_app' ORDER BY table_name,privilege_type",
          )
        ).rows,
        functions: (
          await client.query(
            "SELECT p.proname,p.prosecdef,pg_get_userbyid(p.proowner) owner,p.proconfig,p.proacl::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='zenith_rls' ORDER BY p.proname",
          )
        ).rows,
        migrations: (await client.query('SELECT * FROM migrations ORDER BY id'))
          .rows,
      };
      assert.equal(proof.members.length, 0);
      assert.equal(proof.tables.filter((t) => t.relrowsecurity).length, 79);
      assert(proof.tables.every((t) => t.owner === 'zenith_c2_owner'));
      assert(
        proof.roles.every(
          (r) =>
            !r.rolsuper &&
            !r.rolbypassrls &&
            !r.rolcreatedb &&
            !r.rolcreaterole &&
            !r.rolreplication,
        ),
      );
      if (process.env.ZENITH_EVIDENCE_DIR) {
        const path = join(
          process.env.ZENITH_EVIDENCE_DIR,
          process.argv[3] || 'tenant-role.json',
        );
        assert(!existsSync(path), 'Append-only evidence');
        writeFileSync(path, JSON.stringify(proof, null, 2));
      }
    }
  } finally {
    await client.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

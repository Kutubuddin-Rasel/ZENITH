const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Client } = require('pg');
const { randomUUID } = require('node:crypto');
const { protectedTables } = require('./tenant-rls-fixtures.cjs');
const q = (s) => '"' + s.replaceAll('"', '""') + '"';
async function certify(fixtures, output) {
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(url.username, 'zenith_c2_app');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.pathname, '/zenith_test_a3');
  const c = new Client({ connectionString: url.href });
  await c.connect();
  const records = [],
    sqlLog = [];
  async function sql(text, values = []) {
    try {
      const result = await c.query(text, values);
      sqlLog.push({
        text,
        values,
        rowCount: result.rowCount,
        rows: result.rows,
      });
      return result;
    } catch (error) {
      sqlLog.push({
        text,
        values,
        error: { code: error.code, message: error.message },
      });
      throw error;
    }
  }
  async function transaction(tenant, work) {
    await sql('BEGIN');
    try {
      await sql(
        "SELECT set_config('app.current_tenant',$1,true),set_config('app.scope_xid',pg_current_xact_id()::text,true)",
        [tenant || ''],
      );
      return await work();
    } finally {
      await sql('ROLLBACK');
    }
  }
  async function test(name, work) {
    const start = sqlLog.length;
    try {
      const evidence = await work();
      records.push({
        name,
        passed: true,
        evidence,
        statements: sqlLog.length - start,
      });
    } catch (error) {
      records.push({
        name,
        passed: false,
        error: { code: error.code, message: error.message },
        statements: sqlLog.length - start,
      });
      throw error;
    }
  }
  async function denied(text, values = [], code = '42501') {
    await sql('SAVEPOINT negative');
    let error;
    try {
      await sql(text, values);
    } catch (e) {
      error = e;
    }
    await sql('ROLLBACK TO SAVEPOINT negative');
    await sql('RELEASE SAVEPOINT negative');
    assert(error, 'Statement unexpectedly succeeded: ' + text);
    assert.equal(error.code, code);
    return { code: error.code };
  }
  const A = fixtures.tenants.A,
    B = fixtures.tenants.B;
  const keys = (
    await sql(
      `SELECT c.relname table_name,a.attname column_name FROM pg_constraint p JOIN pg_class c ON c.oid=p.conrelid JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=ANY(p.conkey) WHERE p.contype='p' ORDER BY c.relname,a.attnum`,
    )
  ).rows;
  const selector = (table, row) => {
    const columns = keys
      .filter((k) => k.table_name === table)
      .map((k) => k.column_name);
    assert(columns.length);
    return {
      where: columns
        .map((k, i) => q(k) + ' IS NOT DISTINCT FROM $' + (i + 1))
        .join(' AND '),
      values: columns.map((k) => row[k]),
      first: columns[0],
    };
  };
  const prepareInsert = (table, row) => {
    const columns = fixtures.columns.filter((x) => x.table_name === table);
    const names = columns.map((x) => x.column_name);
    const values = columns.map((x) =>
      /json/.test(x.type)
        ? JSON.stringify(row[x.column_name])
        : row[x.column_name],
    );
    const id = names.indexOf('id');
    if (id >= 0 && columns[id].type === 'uuid') values[id] = randomUUID();
    return {
      text:
        'INSERT INTO public.' +
        q(table) +
        ' (' +
        names.map(q).join(',') +
        ') VALUES (' +
        values.map((_, i) => '$' + (i + 1)).join(',') +
        ')',
      values,
    };
  };
  try {
    await test('actual non-owner role and effective catalog', async () => {
      const role = (
        await sql(
          'SELECT current_user role, pg_backend_pid() pid, r.* FROM pg_roles r WHERE r.rolname=current_user',
        )
      ).rows[0];
      assert.equal(role.role, 'zenith_c2_app');
      for (const field of [
        'rolsuper',
        'rolbypassrls',
        'rolcreatedb',
        'rolcreaterole',
        'rolreplication',
      ])
        assert.equal(role[field], false);
      assert.equal(
        (
          await sql(
            'SELECT * FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname=current_user)',
          )
        ).rowCount,
        0,
      );
      const tables = (
        await sql(
          "SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname",
        )
      ).rows;
      assert.equal(tables.length, 84);
      assert.equal(tables.filter((t) => t.relrowsecurity).length, 79);
      assert.equal(tables.filter((t) => t.relforcerowsecurity).length, 70);
      assert(tables.every((t) => t.owner === 'zenith_c2_owner'));
      const policies = (
        await sql(
          'SELECT c.relname table_name,p.polname,p.polcmd,p.polpermissive,p.polroles,pg_get_expr(p.polqual,p.polrelid) using_expr,pg_get_expr(p.polwithcheck,p.polrelid) check_expr FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid ORDER BY c.relname,p.polcmd',
        )
      ).rows;
      assert.equal(policies.length, 316);
      for (const table of protectedTables)
        assert.deepEqual(
          policies
            .filter((p) => p.table_name === table)
            .map((p) => p.polcmd)
            .sort(),
          ['a', 'd', 'r', 'w'],
        );
      return { role, tables, policies };
    });
    for (const table of protectedTables)
      await test('physical table ' + table, async () => {
        const own = selector(table, A.rows[table]),
          foreign = selector(table, B.rows[table]);
        const insert = prepareInsert(table, B.rows[table]);
        for (const tenant of ['', 'malformed'])
          await transaction(tenant, async () => {
            assert.equal(
              (
                await sql(
                  'SELECT * FROM ' + q(table) + ' WHERE ' + foreign.where,
                  foreign.values,
                )
              ).rowCount,
              0,
            );
            assert.equal(
              (
                await sql(
                  'UPDATE ' +
                    q(table) +
                    ' SET ' +
                    q(foreign.first) +
                    '=' +
                    q(foreign.first) +
                    ' WHERE ' +
                    foreign.where,
                  foreign.values,
                )
              ).rowCount,
              0,
            );
            await denied(insert.text, insert.values);
          });
        await transaction(A.organizationId, async () => {
          assert.equal(
            (
              await sql(
                'SELECT * FROM ' + q(table) + ' WHERE ' + own.where,
                own.values,
              )
            ).rowCount,
            1,
            'Same-tenant positive ' + table,
          );
          assert.equal(
            (
              await sql(
                'SELECT * FROM ' + q(table) + ' WHERE ' + foreign.where,
                foreign.values,
              )
            ).rowCount,
            0,
          );
          assert.equal(
            (
              await sql(
                'SELECT count(*)::int n FROM ' +
                  q(table) +
                  ' WHERE ' +
                  foreign.where,
                foreign.values,
              )
            ).rows[0].n,
            0,
          );
          assert.equal(
            (
              await sql(
                'UPDATE ' +
                  q(table) +
                  ' SET ' +
                  q(own.first) +
                  '=' +
                  q(own.first) +
                  ' WHERE ' +
                  own.where,
                own.values,
              )
            ).rowCount,
            1,
            'Same-tenant write positive ' + table,
          );
          assert.equal(
            (
              await sql(
                'UPDATE ' +
                  q(table) +
                  ' SET ' +
                  q(foreign.first) +
                  '=' +
                  q(foreign.first) +
                  ' WHERE ' +
                  foreign.where,
                foreign.values,
              )
            ).rowCount,
            0,
          );
          assert.equal(
            (
              await sql(
                'DELETE FROM ' + q(table) + ' WHERE ' + foreign.where,
                foreign.values,
              )
            ).rowCount,
            0,
          );
          await denied(insert.text, insert.values);
          // An omitted predicate may touch A, but cannot return or change B.
          const bulk = await sql(
            'UPDATE ' +
              q(table) +
              ' SET ' +
              q(own.first) +
              '=' +
              q(own.first) +
              ' RETURNING *',
          );
          assert(
            !bulk.rows.some((row) =>
              foreign.values.every(
                (v, i) =>
                  JSON.stringify(
                    row[
                      keys.filter((k) => k.table_name === table)[i].column_name
                    ],
                  ) === JSON.stringify(v),
              ),
            ),
          );
          for (const fk of fixtures.foreignKeys.filter(
            (f) => f.child === table && B.rows[f.parent] && f.field !== 'id',
          )) {
            const value = B.rows[fk.parent].id;
            if (!value || value === A.rows[table][fk.field]) continue;
            await denied(
              'UPDATE ' +
                q(table) +
                ' SET ' +
                q(fk.field) +
                '=$' +
                (own.values.length + 1) +
                ' WHERE ' +
                own.where,
              [...own.values, value],
            );
          }
          for (const field of [
            'organizationId',
            'tenantId',
            'userId',
            'projectId',
            'issueId',
            'integrationId',
            'documentId',
          ]) {
            const target = {
              organizationId: 'organizations',
              tenantId: 'organizations',
              userId: 'users',
              projectId: 'projects',
              issueId: 'issues',
              integrationId: 'integrations',
              documentId: 'documents',
            }[field];
            if (
              (table === 'audit_logs' && field === 'projectId') ||
              (table === 'notifications' && field === 'organizationId') ||
              !(field in A.rows[table]) ||
              fixtures.foreignKeys.some(
                (f) => f.child === table && f.field === field,
              ) ||
              !B.rows[target]?.id
            )
              continue;
            await denied(
              'UPDATE ' +
                q(table) +
                ' SET ' +
                q(field) +
                '=$' +
                (own.values.length + 1) +
                ' WHERE ' +
                own.where,
              [...own.values, B.rows[target].id],
            );
          }
        });
        await transaction(B.organizationId, async () => {
          assert.equal(
            (
              await sql(
                'SELECT * FROM ' + q(table) + ' WHERE ' + foreign.where,
                foreign.values,
              )
            ).rowCount,
            1,
          );
          assert.equal(
            (
              await sql(
                'SELECT * FROM ' + q(table) + ' WHERE ' + own.where,
                own.values,
              )
            ).rowCount,
            0,
          );
        });
        return {
          missing: 'empty / writes 42501',
          malformed: 'empty / writes 42501',
          own: 'visible / update 1',
          foreign: 'invisible / update-delete 0 / insert 42501',
          bulk: 'no foreign returned',
          proposedParents: '42501',
        };
      });
    await test('joins pagination aggregate and pgvector use persisted ownership', () =>
      transaction(A.organizationId, async () => {
        assert.equal(
          (
            await sql(
              'SELECT c.id FROM comments c JOIN issues i ON i.id=c."issueId" JOIN projects p ON p.id=i."projectId" WHERE p.id=$1',
              [B.rows.projects.id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await sql(
              'SELECT d.id FROM document_segments d JOIN documents p ON p.id=d."documentId" WHERE p."projectId"=$1 ORDER BY d.embedding::vector <=> $2::vector LIMIT 5',
              [B.rows.projects.id, '[1,0,0]'],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await sql(
              'SELECT d.id FROM document_segments d JOIN documents p ON p.id=d."documentId" WHERE p."projectId"=$1 ORDER BY d.embedding::vector <=> $2::vector LIMIT 5',
              [A.rows.projects.id, '[1,0,0]'],
            )
          ).rowCount,
          1,
        );
        assert.equal(
          (
            await sql('SELECT id FROM projects WHERE id=$1 LIMIT 1 OFFSET 0', [
              B.rows.projects.id,
            ])
          ).rowCount,
          0,
        );
      }));
    await test('typed revisions deny foreign and unknown persisted targets', () =>
      transaction(A.organizationId, async () => {
        await denied('UPDATE revisions SET "entityId"=$2 WHERE id=$1', [
          A.rows.revisions.id,
          B.rows.projects.id,
        ]);
        await denied('UPDATE revisions SET "entityType"=$2 WHERE id=$1', [
          A.rows.revisions.id,
          'UnknownType',
        ]);
      }));
    await test('descriptive metadata cannot replace persisted row ownership', async () => {
      for (const [table, field, value] of [
        ['notifications', 'organizationId', B.organizationId],
        ['audit_logs', 'projectId', B.rows.projects.id],
      ]) {
        await transaction(A.organizationId, async () => {
          assert.equal(
            (
              await sql(
                'UPDATE ' + q(table) + ' SET ' + q(field) + '=$2 WHERE id=$1',
                [A.rows[table].id, value],
              )
            ).rowCount,
            1,
          );
          await sql("SELECT set_config('app.current_tenant',$1,true)", [
            B.organizationId,
          ]);
          assert.equal(
            (
              await sql('SELECT id FROM ' + q(table) + ' WHERE id=$1', [
                A.rows[table].id,
              ])
            ).rowCount,
            0,
          );
        });
      }
    });
    await test('own leaf and junction deletes and inserts remain available', () =>
      transaction(A.organizationId, async () => {
        const leaves = protectedTables.filter(
          (table) => !fixtures.foreignKeys.some((fk) => fk.parent === table),
        );
        assert(leaves.length > 20);
        for (const table of leaves) {
          const own = selector(table, A.rows[table]);
          assert.equal(
            (
              await sql(
                'DELETE FROM ' + q(table) + ' WHERE ' + own.where,
                own.values,
              )
            ).rowCount,
            1,
            'Own delete ' + table,
          );
          const insert = prepareInsert(table, A.rows[table]);
          assert.equal(
            (await sql(insert.text, insert.values)).rowCount,
            1,
            'Own insert ' + table,
          );
        }
        return { tables: leaves };
      }));
    await test('retained audit cannot update or delete; ordinary own receipt can insert', () =>
      transaction(A.organizationId, async () => {
        const id = A.rows.audit_logs.id;
        assert.equal(
          (
            await sql('UPDATE audit_logs SET "isRetained"=true WHERE id=$1', [
              id,
            ])
          ).rowCount,
          1,
        );
        assert.equal(
          (
            await sql('UPDATE audit_logs SET description=$2 WHERE id=$1', [
              id,
              'must refuse',
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (await sql('DELETE FROM audit_logs WHERE id=$1', [id])).rowCount,
          0,
        );
        const insert = prepareInsert('audit_logs', A.rows.audit_logs);
        assert.equal((await sql(insert.text, insert.values)).rowCount, 1);
      }));
    await test('narrow definer helpers refuse foreign parents and absent identity', async () => {
      const calls = [
        ['role_parent(uuid)', B.rows.roles.id],
        ['issue_parent(uuid)', B.rows.issues.id],
        ['workflow_parent(uuid)', B.rows.workflows.id],
        ['ip_parent(text)', B.rows.ip_access_rules.id],
      ];
      for (const tenant of ['', A.organizationId])
        await transaction(tenant, async () => {
          for (const [signature, id] of calls) {
            const name = signature.slice(0, signature.indexOf('('));
            assert.equal(
              (await sql('SELECT zenith_rls.' + name + '($1) allowed', [id]))
                .rows[0].allowed,
              false,
            );
          }
          assert.equal(
            (
              await sql('SELECT zenith_rls.api_rotated_key($1,$2) allowed', [
                B.rows.api_keys.id,
                A.rows.users.id,
              ])
            ).rows[0].allowed,
            false,
          );
          assert.equal(
            (
              await sql('SELECT zenith_rls.release_parent($1,$2) allowed', [
                B.rows.releases.id,
                A.rows.projects.id,
              ])
            ).rows[0].allowed,
            false,
          );
          assert.equal(
            (
              await sql(
                'SELECT zenith_rls.attachment_history_parent($1,$2) allowed',
                [B.rows.attachments.id, A.rows.projects.id],
              )
            ).rows[0].allowed,
            false,
          );
        });
      const funcs = (
        await sql(
          "SELECT p.proname,p.prosecdef,p.proconfig,p.proacl::text,pg_get_userbyid(p.proowner) owner,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='zenith_rls' ORDER BY p.proname",
        )
      ).rows;
      assert.equal(funcs.length, 16);
      assert(
        funcs.every(
          (f) =>
            f.owner === 'zenith_c2_owner' &&
            f.proconfig.includes('search_path=pg_catalog') &&
            !/(?:\{|,)=X\//.test(f.proacl),
        ),
      );
      return funcs;
    });
    await test('shared catalogs are explicit and tenant catalogs reject global rewrites', () =>
      transaction(A.organizationId, async () => {
        assert.equal(
          (
            await sql(
              'SELECT * FROM roles WHERE "isSystemRole" AND "organizationId" IS NULL',
            )
          ).rowCount,
          6,
        );
        const templates = (
          await sql(
            'SELECT * FROM project_templates WHERE "isSystemTemplate" AND "createdBy" IS NULL',
          )
        ).rows;
        assert.equal(templates.length, 18);
        const system = templates[0];
        assert.equal(
          (
            await sql('UPDATE project_templates SET name=$2 WHERE id=$1', [
              system.id,
              'unauthorized',
            ])
          ).rowCount,
          0,
        );
        await sql('SELECT zenith_rls.increment_system_template_usage($1)', [
          system.id,
        ]);
        assert.equal(
          (
            await sql(
              'SELECT "usageCount" FROM project_templates WHERE id=$1',
              [system.id],
            )
          ).rows[0].usageCount,
          system.usageCount + 1,
        );
        await denied('UPDATE permissions SET resource=resource');
      }));
    await test('runtime cannot disable policies alter objects inherit owner or truncate', () =>
      transaction(A.organizationId, async () => {
        for (const text of [
          'ALTER TABLE projects DISABLE ROW LEVEL SECURITY',
          'ALTER POLICY zenith_tenant_select ON projects USING (true)',
          'SET ROLE zenith_c2_owner',
          'CREATE TABLE public.c2_forbidden(id uuid)',
          "CREATE OR REPLACE FUNCTION zenith_rls.current_tenant() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid'",
          'TRUNCATE projects CASCADE',
          'DELETE FROM migrations',
          "SELECT nextval('migrations_id_seq')",
        ])
          await denied(text);
        await sql('SET LOCAL row_security=off');
        await denied('SELECT * FROM projects');
        await sql('SET LOCAL row_security=on');
      }));
    await test('arbitrary shared-role SQL can self-assert B: explicit threat limit', () =>
      transaction(A.organizationId, async () => {
        await sql("SELECT set_config('app.current_tenant',$1,true)", [
          B.organizationId,
        ]);
        assert.equal(
          (
            await sql('SELECT id FROM projects WHERE id=$1', [
              B.rows.projects.id,
            ])
          ).rowCount,
          1,
        );
        return {
          arbitrarySqlCanSpoof: true,
          claim:
            'Protection against omitted/replaced application predicates with trusted scope; not unforgeable tenant identity or resistance to stolen shared DB credentials / arbitrary SQL injection.',
        };
      }));
    return { records, sqlLog };
  } finally {
    await c.end();
    if (output) {
      assert(!fs.existsSync(output), 'Append-only evidence');
      fs.writeFileSync(output, JSON.stringify({ records, sqlLog }, null, 2));
    }
  }
}
module.exports = { certify };
if (require.main === module) {
  const E = process.env.ZENITH_EVIDENCE_DIR;
  const fixtures = JSON.parse(
    fs.readFileSync(
      E + '/' + (process.argv[2] || 'RLS_FIXTURES_R2.json'),
      'utf8',
    ),
  );
  certify(fixtures, E + '/' + (process.argv[3] || 'RLS_SECURITY_R1.json'))
    .then((r) =>
      console.log({
        groups: r.records.length,
        statements: r.sqlLog.length,
        passed: r.records.every((x) => x.passed),
      }),
    )
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}

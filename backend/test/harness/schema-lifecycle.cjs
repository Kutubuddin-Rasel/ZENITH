// Real PostgreSQL E1 certification. Requires an officially migrated disposable fixture.
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { randomUUID, createHash } = require('node:crypto');
const { writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { DataSource, Table } = require('typeorm');
const { ConfigService } = require('@nestjs/config');
const {
  createDatabaseConfig,
} = require('../../src/database/config/database.config');
const { fixtureUrl, requirePostgres } = require('./dependencies');
const protectedTables = [
  'issues',
  'boards',
  'sprints',
  'project_members',
  'webhooks',
  'labels',
  'components',
  'attachments',
  'custom_field_definitions',
  'resource_allocations',
  'resource_forecasts',
  'documents',
  'work_logs',
  'onboarding_progress',
];
const extraIndexes = {
  issues: [
    'idx_issues_project_lexorank',
    'IDX_issues_embedding_hnsw',
    'idx_issues_search_vector',
  ],
  organizations: ['idx_org_slug', 'idx_org_stripe'],
  users: ['idx_user_org_id'],
  notifications: ['IDX_notification_snooze_due'],
};
let db, tables;
const q = (name) => '"' + name.replaceAll('"', '""') + '"';
async function connect() {
  const url = fixtureUrl('TEST_DATABASE_URL');
  const { autoLoadEntities: _auto, ...options } = createDatabaseConfig(
    new ConfigService(),
  );
  assert.equal(options.host, url.hostname);
  assert.equal(options.port, Number(url.port));
  assert.equal(options.database, url.pathname.slice(1));
  assert.ok(
    options.username === decodeURIComponent(url.username) &&
      options.password === decodeURIComponent(url.password),
    'TEST_DATABASE_URL must use the same synthetic credentials as DATABASE_*',
  );
  await requirePostgres();
  db = new DataSource({ ...options, logging: false, replication: undefined });
  await db.initialize();
  const runner = db.createQueryRunner();
  try {
    tables = await runner.getTables(db.entityMetadatas.map((m) => m.tablePath));
  } finally {
    await runner.release();
  }
}
// pg_dump reparses CHECK DDL and can distribute a varchar[] -> text[] cast
// over its literal elements. Canonicalize by the same PostgreSQL parser, twice
// to reach stable deparse form; retain raw definitions outside the fingerprint.
// Only session-local temporary tables are touched, never application schema/data.
async function canonicalCheck(table, definition) {
  const runner = db.createQueryRunner();
  const temporary = 'e1_check_' + randomUUID().replaceAll('-', '');
  await runner.connect();
  try {
    await runner.query(`CREATE TEMP TABLE ${q(temporary)} (LIKE ${q(table)})`);
    for (let pass = 0; pass < 2; pass++) {
      await runner.query(
        `ALTER TABLE ${q(temporary)} ADD CONSTRAINT e1_check ${definition}`,
      );
      const [parsed] = await runner.query(
        'SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid=$1::regclass AND conname=$2',
        [temporary, 'e1_check'],
      );
      definition = parsed.definition;
      await runner.query(
        `ALTER TABLE ${q(temporary)} DROP CONSTRAINT e1_check`,
      );
    }
    return definition;
  } finally {
    await runner.query(`DROP TABLE ${q(temporary)}`);
    await runner.release();
  }
}
async function inventory() {
  const queries = {
    tables: `SELECT c.relname AS name, c.relkind AS kind, c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S') ORDER BY c.relname`,
    columns: `SELECT c.relname AS table_name, a.attname AS name, a.attnum AS position, format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS required, pg_get_expr(d.adbin,d.adrelid) AS default, a.attidentity AS identity, a.attgenerated AS generated FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`,
    constraints: `SELECT c.relname AS table_name, con.conname AS name, con.contype AS type, pg_get_constraintdef(con.oid) AS definition, ARRAY(SELECT a.attname::text FROM unnest(con.conkey) WITH ORDINALITY k(attnum,position) JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.attnum ORDER BY k.position) AS columns FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.relname,con.conname`,
    indexes: `SELECT t.relname AS table_name,c.relname AS name,pg_get_indexdef(i.indexrelid) AS definition,i.indisunique AS unique,ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY k(attnum,position) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum ORDER BY k.position) AS columns FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_class t ON t.oid=i.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' ORDER BY t.relname,c.relname`,
    enums: `SELECT t.typname AS name,array_agg(e.enumlabel ORDER BY e.enumsortorder) AS values FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' GROUP BY t.typname ORDER BY t.typname`,
    extensions: `SELECT extname AS name,extversion AS version FROM pg_extension ORDER BY extname`,
    functions: `SELECT p.proname AS name,pg_get_function_identity_arguments(p.oid) AS arguments,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e') ORDER BY p.proname,arguments`,
    triggers: `SELECT c.relname AS table_name,t.tgname AS name,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY c.relname,t.tgname`,
    policies: `SELECT tablename,policyname,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname`,
    sequences: `SELECT sequencename,start_value,min_value,max_value,increment_by,cycle,cache_size FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename`,
  };
  const schema = {};
  for (const [key, sql] of Object.entries(queries))
    schema[key] = await db.query(sql);
  const rawCheckDefinitions = [];
  for (const constraint of schema.constraints.filter((c) => c.type === 'c')) {
    rawCheckDefinitions.push({ ...constraint });
    constraint.definition = await canonicalCheck(
      constraint.table_name,
      constraint.definition,
    );
  }
  const data = {};
  for (const table of schema.tables.filter((t) => t.kind === 'r')) {
    data[table.name] = await db.query(
      `SELECT to_jsonb(t) AS row FROM ${q(table.name)} t ORDER BY to_jsonb(t)::text`,
    );
  }
  const sequenceState = {};
  for (const sequence of schema.sequences) {
    sequenceState[sequence.sequencename] = await db.query(
      `SELECT last_value::text AS last_value, is_called FROM ${q(sequence.sequencename)}`,
    );
  }
  return {
    schema,
    sequenceState,
    rawCheckDefinitions,
    fingerprint: createHash('sha256')
      .update(JSON.stringify(schema))
      .digest('hex'),
    data,
  };
}
function save(label, value) {
  assert.ok(process.env.ZENITH_EVIDENCE_DIR, 'ZENITH_EVIDENCE_DIR is required');
  const prefix = process.argv.includes('--inventory-only')
    ? ''
    : process.env.E1_OUTPUT_PREFIX || '';
  const file = join(process.env.ZENITH_EVIDENCE_DIR, prefix + label + '.json');
  assert.equal(existsSync(file), false, 'Evidence must never be overwritten');
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  console.log(label, value.fingerprint || 'saved');
}
async function insert(tableName, values = {}) {
  const table = tables.find((t) => t.name.replace('public.', '') === tableName);
  assert.ok(table, tableName);
  for (const c of table.columns) {
    if (
      c.isNullable ||
      c.default !== undefined ||
      c.isGenerated ||
      c.name in values
    )
      continue;
    if (c.enum?.length) values[c.name] = c.enum[0];
    else if (c.type.includes('timestamp') || c.type === 'date')
      values[c.name] = '2026-10-04T00:00:00Z';
    else if (c.type === 'uuid') values[c.name] = randomUUID();
    else if (
      ['integer', 'bigint', 'numeric', 'double precision', 'real'].includes(
        c.type,
      )
    )
      values[c.name] = 1;
    else if (c.type === 'boolean') values[c.name] = false;
    else if (c.type === 'jsonb' || c.type === 'json') values[c.name] = '{}';
    else values[c.name] = 'synthetic-' + randomUUID();
  }
  const keys = Object.keys(values);
  const [row] = await db.query(
    `INSERT INTO ${q(tableName)} (${keys.map(q).join(',')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING *`,
    Object.values(values),
  );
  return row;
}
if (process.argv.includes('--inventory-only')) {
  (async () => {
    try {
      await connect();
      save(process.env.E1_SNAPSHOT_LABEL, await inventory());
    } finally {
      if (db?.isInitialized) await db.destroy();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
} else {
  before(connect);
  after(async () => {
    if (db?.isInitialized) await db.destroy();
  });
  test('real catalog equals the complete metadata union and explicit database-only objects', async () => {
    const expectedNames = [
      ...new Set(db.entityMetadatas.map((m) => m.tableName)),
    ].sort();
    assert.equal(expectedNames.length, 83);
    const catalog = await inventory();
    assert.deepEqual(
      catalog.schema.tables.filter((t) => t.kind === 'r').map((t) => t.name),
      [...expectedNames, 'migrations'].sort(),
    );
    for (const name of expectedNames) {
      const actual = tables.find((t) => t.name.replace('public.', '') === name);
      const projections = db.entityMetadatas.filter(
        (m) => m.tableName === name,
      );
      const columnNames = [
        ...new Set(
          projections.flatMap((m) => m.columns.map((c) => c.databaseName)),
        ),
      ];
      if (name === 'issues') columnNames.push('embedding_vector');
      assert.deepEqual(
        actual.columns.map((c) => c.name).sort(),
        columnNames.sort(),
        name + ' column identities',
      );
      for (const metadata of projections) {
        const expected = Table.create(metadata, db.driver);
        for (const column of expected.columns) {
          const found = actual.columns.find((c) => c.name === column.name);
          assert.ok(found, name + '.' + column.name);
          for (const key of [
            'type',
            'length',
            'precision',
            'scale',
            'isArray',
            'isNullable',
            'isPrimary',
            'isGenerated',
            'generationStrategy',
            'enumName',
            'enum',
          ]) {
            assert.deepEqual(
              found[key],
              column[key],
              name + '.' + column.name + ' ' + key,
            );
          }
          if (!column.isGenerated && found.default !== column.default) {
            if (found.default === undefined || column.default === undefined) {
              assert.equal(
                found.default,
                column.default,
                name + '.' + column.name + ' default presence',
              );
            } else {
              const type = catalog.schema.columns.find(
                (c) => c.table_name === name && c.name === column.name,
              ).type;
              const [value] = await db.query(
                `SELECT (${found.default})::${type} IS NOT DISTINCT FROM (${column.default})::${type} AS equivalent`,
              );
              assert.equal(
                value.equivalent,
                true,
                name + '.' + column.name + ' default semantics',
              );
            }
          }
        }
        assert.deepEqual(
          actual.checks.map((c) => c.name).sort(),
          expected.checks.map((c) => c.name).sort(),
          name + ' check identities',
        );
        for (const check of expected.checks) {
          assert.equal(
            catalog.schema.constraints.find(
              (c) => c.table_name === name && c.name === check.name,
            ).definition,
            await canonicalCheck(name, `CHECK (${check.expression})`),
            check.name,
          );
        }
        assert.deepEqual(
          actual.exclusions,
          expected.exclusions,
          name + ' exclusions',
        );
        const uniqueKeys = new Set();
        for (const unique of expected.uniques) {
          const key = JSON.stringify(unique.columnNames);
          if (uniqueKeys.has(key)) continue;
          uniqueKeys.add(key);
          const found = catalog.schema.constraints.find(
            (c) =>
              c.table_name === name && c.name === unique.name && c.type === 'u',
          );
          assert.ok(found, unique.name);
          assert.deepEqual(found.columns, unique.columnNames);
        }
        for (const index of expected.indices) {
          // TypeORM getTables sorts index columns alphabetically. PostgreSQL's
          // indkey ordinality preserves the actual key order we must certify.
          const found = catalog.schema.indexes.find(
            (i) => i.table_name === name && i.name === index.name,
          );
          assert.ok(found, index.name);
          assert.equal(found.unique, index.isUnique);
          assert.deepEqual(found.columns, index.columnNames);
        }
        const primary = catalog.schema.constraints.find(
          (c) => c.table_name === name && c.type === 'p',
        );
        assert.ok(primary, name + ' primary key');
        assert.deepEqual(
          primary.columns,
          metadata.primaryColumns.map((c) => c.databaseName),
        );
        for (const fk of metadata.foreignKeys) {
          const found = actual.foreignKeys.find((f) => f.name === fk.name);
          assert.ok(found, fk.name);
          assert.deepEqual(found.columnNames, fk.columnNames);
          assert.equal(
            found.referencedTableName.replace('public.', ''),
            fk.referencedTablePath,
          );
          assert.deepEqual(
            found.referencedColumnNames,
            fk.referencedColumnNames,
          );
          assert.equal(
            found.onDelete,
            fk.referencedTablePath === 'projects' &&
              protectedTables.includes(name)
              ? 'RESTRICT'
              : fk.onDelete || 'NO ACTION',
          );
          assert.equal(found.onUpdate, fk.onUpdate || 'NO ACTION');
        }
      }
      const expectedIndices = [
        ...new Set(
          projections.flatMap((m) =>
            Table.create(m, db.driver).indices.map((i) => i.name),
          ),
        ),
      ]
        .concat(extraIndexes[name] || [])
        .sort();
      assert.deepEqual(
        actual.indices.map((i) => i.name).sort(),
        expectedIndices,
        name + ' index identities',
      );
      const uniqueByColumns = new Map();
      for (const unique of projections.flatMap(
        (m) => Table.create(m, db.driver).uniques,
      )) {
        const key = JSON.stringify(unique.columnNames);
        if (!uniqueByColumns.has(key)) uniqueByColumns.set(key, unique.name);
      }
      const expectedUniques = [...uniqueByColumns.values()].sort();
      assert.deepEqual(
        actual.uniques.map((u) => u.name).sort(),
        expectedUniques,
        name + ' unique identities',
      );
      const expectedFKs = [
        ...new Set(
          projections.flatMap((m) => m.foreignKeys.map((f) => f.name)),
        ),
      ];
      if (name === 'project_members')
        expectedFKs.push('FK_project_member_role_id');
      assert.deepEqual(
        actual.foreignKeys.map((f) => f.name).sort(),
        expectedFKs.sort(),
        name + ' FK identities',
      );
    }
    const retainedIndexes = {
      idx_issues_project_lexorank: {
        columns: ['projectId', 'lexorank'],
        method: 'btree',
      },
      idx_issues_search_vector: { columns: ['searchVector'], method: 'gin' },
      IDX_issues_embedding_hnsw: {
        columns: ['embedding_vector'],
        method: 'hnsw',
        opclass: 'vector_cosine_ops',
      },
      idx_org_slug: { columns: ['slug'], method: 'btree' },
      idx_org_stripe: {
        columns: ['stripeCustomerId'],
        method: 'btree',
        predicate: '("stripeCustomerId" IS NOT NULL)',
      },
      idx_user_org_id: { columns: ['organizationId'], method: 'btree' },
      IDX_notification_snooze_due: {
        columns: ['snoozedUntil'],
        method: 'btree',
        predicate: "(status = 'snoozed'::notifications_status_enum)",
      },
    };
    for (const [name, expected] of Object.entries(retainedIndexes)) {
      const found = catalog.schema.indexes.find((i) => i.name === name);
      assert.ok(found, name);
      assert.deepEqual(found.columns, expected.columns, name);
      assert.equal(found.unique, false, name);
      assert.ok(
        found.definition.includes(' USING ' + expected.method + ' '),
        name,
      );
      if (expected.opclass)
        assert.ok(found.definition.includes(expected.opclass), name);
      if (expected.predicate)
        assert.ok(
          found.definition.endsWith(' WHERE ' + expected.predicate),
          name,
        );
      else assert.ok(!found.definition.includes(' WHERE '), name);
    }
    const roleFK = tables
      .find((t) => t.name.replace('public.', '') === 'project_members')
      .foreignKeys.find((f) => f.name === 'FK_project_member_role_id');
    assert.deepEqual(roleFK.columnNames, ['roleId']);
    assert.equal(roleFK.referencedTableName.replace('public.', ''), 'roles');
    assert.deepEqual(roleFK.referencedColumnNames, ['id']);
    assert.equal(roleFK.onDelete, 'SET NULL');
    assert.equal(roleFK.onUpdate, 'NO ACTION');
    assert.deepEqual(
      catalog.schema.extensions.map((e) => e.name),
      ['plpgsql', 'uuid-ossp', 'vector'],
    );
    assert.equal(catalog.schema.functions.length, 1);
    assert.equal(
      catalog.schema.functions[0].name,
      'issues_search_vector_update',
    );
    assert.equal(catalog.schema.triggers.length, 1);
    assert.equal(
      catalog.schema.triggers[0].name,
      'issues_search_vector_trigger',
    );
    assert.deepEqual(catalog.schema.policies, []);
    assert.ok(catalog.schema.tables.every((t) => !t.rls && !t.force_rls));
    const vector = catalog.schema.columns.find(
      (c) => c.table_name === 'issues' && c.name === 'embedding_vector',
    );
    assert.equal(vector.type, 'vector(1536)');
    assert.equal(vector.required, false);
    assert.equal(vector.default, null);
    assert.equal(
      catalog.schema.columns.find(
        (c) => c.table_name === 'document_segments' && c.name === 'embedding',
      ).type,
      'double precision[]',
    );
    assert.deepEqual(
      await db.query('SELECT timestamp,name FROM migrations ORDER BY id'),
      [
        {
          timestamp: '1791072000000',
          name: 'PreDeploymentBaseline1791072000000',
        },
      ],
    );
    save('clean-schema', catalog);
  });
  test('linked synthetic data, shared projections and insert/update full-text search work', async () => {
    const org = await insert('organizations', {
      name: 'Synthetic E1 organization',
    });
    const user = await insert('users', {
      organizationId: org.id,
      email: 'e1-' + randomUUID() + '@example.invalid',
      passwordHash: 'synthetic-hash',
      name: 'Synthetic E1 user',
    });
    const project = await insert('projects', { organizationId: org.id });
    const permission = await insert('permissions', {
      resource: 'e1_' + randomUUID(),
      action: 'read',
    });
    const role = await insert('roles', { organizationId: org.id });
    await insert('role_permissions', {
      roleId: role.id,
      permissionId: permission.id,
    });
    await insert('project_members', {
      projectId: project.id,
      userId: user.id,
      roleId: role.id,
    });
    const issue = await insert('issues', {
      projectId: project.id,
      reporterId: user.id,
      title: 'Lifecycle quasar',
      description: 'initial fixture text',
      embedding: [0.25, 0.75],
    });
    const comment = await insert('comments', {
      issueId: issue.id,
      authorId: user.id,
    });
    await insert('attachments', {
      projectId: project.id,
      issueId: issue.id,
      commentId: comment.id,
      uploaderId: user.id,
      filepath: 'synthetic/e1.txt',
    });
    await insert('notifications', { userId: user.id, organizationId: org.id });
    await insert('invites', {
      inviterId: user.id,
      projectId: project.id,
      inviteeEmail: 'synthetic@example.invalid',
    });
    await insert('organization_invitations', {
      organizationId: org.id,
      invitedById: user.id,
      email: 'synthetic-org@example.invalid',
    });
    const policy = await db
      .getRepository('SessionPolicy')
      .save({ userId: user.id, sessionTimeoutMinutes: 42 });
    const preference = await db
      .getRepository('NotificationPreference')
      .findOneByOrFail({ userId: user.id });
    assert.equal(preference.id, policy.id);
    assert.equal(preference.notifyOnNewLogin, true);
    await db
      .getRepository('NotificationPreference')
      .update(policy.id, { notifyOnSecurityEvent: false });
    assert.equal(
      (
        await db
          .getRepository('SessionPolicy')
          .findOneByOrFail({ id: policy.id })
      ).sessionTimeoutMinutes,
      42,
    );
    const document = await insert('documents', {
      projectId: project.id,
      path: 'synthetic/e1.md',
      hash: 'synthetic-hash',
    });
    await insert('document_segments', {
      documentId: document.id,
      content: 'Synthetic document context',
      embedding: [0.1, 0.2],
    });
    assert.equal(
      (
        await db.query(
          `SELECT "searchVector" @@ plainto_tsquery('english','quasar') AS found FROM issues WHERE id=$1`,
          [issue.id],
        )
      )[0].found,
      true,
    );
    await db.query('UPDATE issues SET title=$1, description=$2 WHERE id=$3', [
      'Lifecycle nebula',
      'updated context',
      issue.id,
    ]);
    assert.equal(
      (
        await db.query(
          `SELECT "searchVector" @@ plainto_tsquery('english','nebula') AS found, "searchVector" @@ plainto_tsquery('english','quasar') AS stale FROM issues WHERE id=$1`,
          [issue.id],
        )
      )[0].stale,
      false,
    );
    const { SearchService } = require('../../src/search/search.service');
    const cache = new Map();
    const search = new SearchService(
      db.getRepository('Issue'),
      db.getRepository('Project'),
      db.getRepository('User'),
      db.getRepository('SearchAnalytics'),
      { getTenantId: () => org.id },
      {
        get: async (key) => cache.get(key) || null,
        set: async (key, value) => {
          cache.set(key, value);
          return true;
        },
      },
    );
    await assert.rejects(
      search.search({ q: 'nebula', page: 1, limit: 10 }, user.id),
      /ts_rank\(issue.*alias was not found/,
    );
    // Existing pagination/rank alias failure belongs to Search, not E1.
    // Execute the canonical column's real SQL separately to certify schema.
    assert.equal(
      (
        await db.query(
          `SELECT count(*)::int AS n FROM issues WHERE \"projectId\"=$1 AND \"searchVector\" @@ plainto_tsquery('english',$2)`,
          [project.id, 'nebula'],
        )
      )[0].n,
      1,
    );
    for (const name of protectedTables)
      assert.equal(
        tables
          .find((t) => t.name.replace('public.', '') === name)
          .foreignKeys.find(
            (f) => f.referencedTableName.replace('public.', '') === 'projects',
          ).onDelete,
        'RESTRICT',
        name,
      );
    // Isolate every protected relation so another FK cannot mask its behavior.
    for (const name of protectedTables) {
      const isolated = await insert('projects', { organizationId: org.id });
      const values = { projectId: isolated.id };
      if (
        ['project_members', 'work_logs', 'onboarding_progress'].includes(name)
      )
        values.userId = user.id;
      if (name === 'attachments') values.uploaderId = user.id;
      if (name === 'custom_field_definitions') values.organizationId = org.id;
      if (name === 'work_logs') values.issueId = issue.id;
      await insert(name, values);
      const fk = tables
        .find((t) => t.name.replace('public.', '') === name)
        .foreignKeys.find(
          (f) => f.referencedTableName.replace('public.', '') === 'projects',
        );
      await assert.rejects(
        db.query('DELETE FROM projects WHERE id=$1', [isolated.id]),
        { code: '23503', constraint: fk.name },
      );
      assert.equal(
        (
          await db.query(
            `SELECT count(*)::int AS n FROM ${q(name)} WHERE "projectId"=$1`,
            [isolated.id],
          )
        )[0].n,
        1,
        name + ' child preserved',
      );
      assert.equal(
        (
          await db.query(
            'SELECT count(*)::int AS n FROM projects WHERE id=$1',
            [isolated.id],
          )
        )[0].n,
        1,
        name + ' parent preserved',
      );
      await db.query(`DELETE FROM ${q(name)} WHERE "projectId"=$1`, [
        isolated.id,
      ]);
      await db.query('DELETE FROM projects WHERE id=$1', [isolated.id]);
    }
    await assert.rejects(
      db.query('DELETE FROM projects WHERE id=$1', [project.id]),
      { code: '23503' },
    );
    assert.equal(
      (
        await db.query('SELECT count(*)::int AS n FROM issues WHERE id=$1', [
          issue.id,
        ])
      )[0].n,
      1,
    );
    await assert.rejects(
      db.query('UPDATE project_members SET "roleId"=$1 WHERE "projectId"=$2', [
        randomUUID(),
        project.id,
      ]),
      { code: '23503' },
    );
    // This role is fixture-only. SET NULL preserves the membership when removed.
    await db.query('DELETE FROM roles WHERE id=$1', [role.id]);
    assert.equal(
      (
        await db.query(
          'SELECT "roleId" FROM project_members WHERE "projectId"=$1',
          [project.id],
        )
      )[0].roleId,
      null,
    );
    const newRole = await insert('roles', { organizationId: org.id });
    await insert('role_permissions', {
      roleId: newRole.id,
      permissionId: permission.id,
    });
    await db.query(
      'UPDATE project_members SET "roleId"=$1 WHERE "projectId"=$2',
      [newRole.id, project.id],
    );
    save('synthetic-data', await inventory());
  });
}

const protectedTables = [
  'access_rule_history',
  'achievement_progress',
  'ai_feedback',
  'ai_prediction_logs',
  'ai_suggestions',
  'api_keys',
  'attachment_history',
  'attachments',
  'audit_logs',
  'automation_rules',
  'board_columns',
  'boards',
  'comments',
  'components',
  'custom_field_definitions',
  'custom_field_values',
  'deployment_webhooks',
  'document_segments',
  'documents',
  'external_data',
  'integration_sync_logs',
  'integrations',
  'invites',
  'ip_access_rules',
  'issue_components',
  'issue_labels',
  'issue_links',
  'issue_releases',
  'issues',
  'labels',
  'login_history',
  'notifications',
  'onboarding_progress',
  'organization_invitations',
  'organization_settings',
  'organizations',
  'preference_history',
  'project_access_settings',
  'project_members',
  'project_metrics',
  'project_security_policies',
  'project_templates',
  'projects',
  'release_attachments',
  'releases',
  'resource_allocations',
  'resource_conflicts',
  'resource_forecasts',
  'revisions',
  'role_permissions',
  'roles',
  'saml_configs',
  'satisfaction_metrics',
  'satisfaction_surveys',
  'search_analytics',
  'search_index',
  'sessions',
  'skill_matrix',
  'sprint_issues',
  'sprint_snapshots',
  'sprints',
  'telemetry_daily_metrics',
  'two_factor_auth',
  'usage_records',
  'user_achievements',
  'user_capacity',
  'user_preferences',
  'user_security_settings',
  'user_sessions',
  'users',
  'watchers',
  'webhook_logs',
  'webhooks',
  'work_logs',
  'workflow_executions',
  'workflow_statuses',
  'workflow_templates',
  'workflow_transitions',
  'workflows',
];
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const fs = require('node:fs');
const quote = (value) => '"' + value.replaceAll('"', '""') + '"';
async function seedFixtures(client) {
  const role = (await client.query('SELECT current_user role')).rows[0].role;
  assert.equal(
    role,
    'zenith_c2_owner',
    'Only the separate schema owner prepares fixture rows',
  );
  const columns = (
    await client.query(`SELECT c.relname table_name, a.attname column_name, format_type(a.atttypid,a.atttypmod) type, a.attnotnull required, pg_get_expr(d.adbin,d.adrelid) default_value,
    (SELECT json_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=a.atttypid) enum_values
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname,a.attnum`)
  ).rows;
  const foreignKeys = (
    await client.query(
      `SELECT c.relname child,p.relname parent,a.attname field FROM pg_constraint f JOIN pg_class c ON c.oid=f.conrelid JOIN pg_class p ON p.oid=f.confrelid JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=f.conkey[1] WHERE f.contype='f'`,
    )
  ).rows;
  const shared = {};
  for (const table of ['permissions', 'achievements', 'workflow_categories']) {
    let row = (
      await client.query('SELECT * FROM public.' + quote(table) + ' LIMIT 1')
    ).rows[0];
    if (!row) row = await insert(table, {}, {}, 'shared');
    shared[table] = row;
  }
  const result = { role, columns, foreignKeys, tenants: {}, shared };
  for (const tenant of ['A', 'B']) {
    const organizationId =
      tenant === 'A'
        ? 'b11af729-218e-41a6-8a6a-9c38bc751bd7'
        : '7f06af20-3caa-4e81-879e-0f0cf1a3f089';
    const projectId =
      tenant === 'A'
        ? '010dbf54-ff19-4406-ae51-79e1d801dfae'
        : '1e4a2abb-e04a-4724-874e-a80160f5cdf9';
    await client.query('BEGIN');
    try {
      await client.query(
        "SELECT set_config('app.current_tenant',$1,true),set_config('app.scope_xid',pg_current_xact_id()::text,true)",
        [organizationId],
      );
      const rows = { ...shared };
      rows.organizations = (
        await client.query('SELECT * FROM organizations WHERE id=$1', [
          organizationId,
        ])
      ).rows[0];
      rows.projects = (
        await client.query('SELECT * FROM projects WHERE id=$1', [projectId])
      ).rows[0];
      assert(rows.organizations && rows.projects);
      const installed = (
        await client.query(
          "SELECT relrowsecurity FROM pg_class WHERE oid='public.projects'::regclass",
        )
      ).rows[0].relrowsecurity;
      if (installed) {
        const observer = new Client({
          connectionString: process.env.TEST_DATABASE_URL,
        });
        await observer.connect();
        try {
          await observer.query('BEGIN');
          await observer.query(
            "SELECT set_config('app.current_tenant',$1,true),set_config('app.scope_xid',pg_current_xact_id()::text,true)",
            [organizationId],
          );
          for (const table of protectedTables.filter((t) => !rows[t])) {
            const filter =
              table === 'role_permissions'
                ? ' WHERE "roleId" IN (SELECT id FROM public.roles WHERE NOT "isSystemRole")'
                : table === 'roles'
                ? ' WHERE NOT "isSystemRole"'
                : table === 'project_templates'
                  ? ' WHERE NOT "isSystemTemplate"'
                  : '';
            const existing = (
              await observer.query(
                'SELECT * FROM public.' + quote(table) + filter + ' LIMIT 1',
              )
            ).rows[0];
            if (existing) rows[table] = existing;
          }
          await observer.query('ROLLBACK');
        } finally {
          await observer.end();
        }
      }
      const pending = protectedTables.filter((t) => !rows[t]);
      while (pending.length) {
        let progress = false;
        for (const table of [...pending]) {
          const required = foreignKeys.filter(
            (f) =>
              f.child === table &&
              columns.some(
                (c) =>
                  c.table_name === table &&
                  c.column_name === f.field &&
                  c.required,
              ),
          );
          if (required.some((f) => !rows[f.parent])) continue;
          const scalarParents = {
            userId: 'users',
            projectId: 'projects',
            issueId: 'issues',
            integrationId: 'integrations',
            documentId: 'documents',
          };
          if (
            columns.some(
              (c) =>
                c.table_name === table &&
                c.required &&
                scalarParents[c.column_name] &&
                !rows[scalarParents[c.column_name]],
            )
          )
            continue;
          if (
            [
              'project_templates',
              'resource_conflicts',
              'skill_matrix',
              'user_capacity',
            ].includes(table) &&
            !rows.users
          )
            continue;
          const override = {};
          if (table === 'users')
            Object.assign(override, {
              organizationId,
              name: 'C2 ' + tenant,
              email:
                'c2-sql-' + tenant + '-' + randomUUID() + '@example.invalid',
              passwordHash: 'synthetic-disabled-login',
              isActive: true,
            });
          if (table === 'roles')
            Object.assign(override, { organizationId, isSystemRole: false });
          if (table === 'project_templates')
            Object.assign(override, {
              isSystemTemplate: false,
              createdBy: rows.users.id,
              templateConfig: {},
            });
          if (table === 'revisions')
            Object.assign(override, {
              entityType: 'Project',
              entityId: projectId,
            });
          if (table === 'attachment_history')
            Object.assign(override, {
              projectId,
              attachmentId: rows.attachments?.id || randomUUID(),
            });
          if (table === 'api_keys')
            Object.assign(override, {
              keyPrefix: 'c2-' + tenant + '-' + randomUUID().slice(0, 8),
              keyHash: 'synthetic-disabled-key-' + randomUUID(),
              isActive: true,
            });
          if (table === 'user_sessions')
            override.tokenHash = 'c2-' + tenant + '-' + randomUUID();
          if (table === 'sessions')
            override.sessionId = randomUUID().replaceAll('-', '');
          rows[table] = await insert(table, rows, override, tenant);
          pending.splice(pending.indexOf(table), 1);
          progress = true;
        }
        assert(progress, 'Unresolved fixture parents: ' + pending.join(','));
      }
      await client.query('COMMIT');
      result.tenants[tenant] = {
        organizationId,
        rows: Object.fromEntries(protectedTables.map((t) => [t, rows[t]])),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
  return result;
  async function insert(table, parents, override, tenant) {
    const values = { ...override };
    const local = columns.filter((c) => c.table_name === table);
    for (const col of local) {
      const field = col.column_name;
      if (field in values) continue;
      const fk = foreignKeys.find(
        (f) => f.child === table && f.field === field,
      );
      if (fk && parents[fk.parent]) {
        values[field] = parents[fk.parent].id;
        continue;
      }
      if (
        ['organizationId', 'tenantId', 'orgId'].includes(field) &&
        parents.organizations
      ) {
        values[field] = parents.organizations.id;
        continue;
      }
      const scalar = {
        userId: 'users',
        projectId: 'projects',
        issueId: 'issues',
        integrationId: 'integrations',
        documentId: 'documents',
      }[field];
      if (scalar && parents[scalar]) {
        values[field] = parents[scalar].id;
        continue;
      }
      if (!col.required || col.default_value) continue;
      if (col.enum_values) values[field] = col.enum_values[0];
      else if (col.type === 'uuid') values[field] = randomUUID();
      else if (/int|numeric|double|real/.test(col.type)) values[field] = 1;
      else if (col.type === 'boolean') values[field] = true;
      else if (/timestamp|date/.test(col.type))
        values[field] = new Date(Date.now() + 86400000);
      else if (/json/.test(col.type)) values[field] = JSON.stringify({});
      else if (col.type.endsWith('[]')) values[field] = [];
      else if (/^vector/.test(col.type))
        values[field] = JSON.stringify(
          Array.from(
            { length: Number(/\((\d+)\)/.exec(col.type)?.[1] || 3) },
            (_, i) => (i === 0 ? 1 : 0),
          ),
        );
      else if (/inet|cidr/.test(col.type)) values[field] = '127.0.0.1';
      else values[field] = tenant + '-' + randomUUID().slice(0, 8);
    }
    const keys = Object.keys(values);
    const sql =
      'INSERT INTO public.' +
      quote(table) +
      ' (' +
      keys.map(quote).join(',') +
      ') VALUES (' +
      keys.map((_, i) => '$' + (i + 1)).join(',') +
      ') RETURNING *';
    try {
      return (
        await client.query(
          sql,
          keys.map((k) => values[k]),
        )
      ).rows[0];
    } catch (error) {
      error.message = 'Fixture ' + table + ': ' + error.message;
      throw error;
    }
  }
}
module.exports = { protectedTables, seedFixtures };
if (require.main === module)
  (async () => {
    const c = new Client({
      connectionString: process.env.ZENITH_TEST_SETUP_DATABASE_URL,
    });
    await c.connect();
    try {
      const data = await seedFixtures(c);
      const path =
        process.env.ZENITH_EVIDENCE_DIR +
        '/' +
        (process.argv[2] || 'RLS_FIXTURES_R1.json');
      assert(!fs.existsSync(path));
      fs.writeFileSync(path, JSON.stringify(data, null, 2));
      console.log({ protectedPairs: protectedTables.length, role: data.role });
    } finally {
      await c.end();
    }
  })().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

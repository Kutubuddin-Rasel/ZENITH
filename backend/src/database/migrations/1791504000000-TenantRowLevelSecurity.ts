import { MigrationInterface, QueryRunner } from 'typeorm';
import { C2_REFERENCE_CATALOG } from './support/tenant-rls-catalog1791504000000';

export class TenantRowLevelSecurity1791504000000 implements MigrationInterface {
  name = 'TenantRowLevelSecurity1791504000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE SCHEMA zenith_rls');
    await queryRunner.query('REVOKE ALL ON SCHEMA zenith_rls FROM PUBLIC');
    await queryRunner.query(
      "CREATE FUNCTION zenith_rls.current_tenant() RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $function$\nSELECT CASE WHEN current_setting('app.scope_xid', true) = pg_current_xact_id_if_assigned()::text AND current_setting('app.current_tenant', true) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN current_setting('app.current_tenant', true)::uuid ELSE NULL END\n$function$",
    );
    await queryRunner.query(
      "CREATE FUNCTION zenith_rls.auth(kind text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $function$\nSELECT COALESCE(current_setting('app.current_tenant', true) = '' AND current_setting('app.scope_xid', true) = pg_current_xact_id_if_assigned()::text AND current_setting('app.auth_kind', true) = kind AND kind IN ('user-id','user-email','session-id','session-token','verification-token','api-prefix','api-id','heartbeat','registration'), false)\n$function$",
    );
    await queryRunner.query(
      "CREATE FUNCTION zenith_rls.auth_value() RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $function$\nSELECT current_setting('app.auth_value', true)\n$function$",
    );
    await queryRunner.query(
      "CREATE FUNCTION zenith_rls.auth_aux_uuid(part integer) RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $function$\nSELECT CASE WHEN part IN (1,2) AND split_part(current_setting('app.auth_aux', true), ':', part) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN split_part(current_setting('app.auth_aux', true), ':', part)::uuid ELSE NULL END\n$function$",
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.auth_user_matches(row_id uuid, proposed_org uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT EXISTS (SELECT 1 FROM public.users u WHERE u.id = row_id AND u."organizationId" IS NOT DISTINCT FROM proposed_org AND ((zenith_rls.auth(\'user-id\') AND u.id::text = zenith_rls.auth_value()) OR (zenith_rls.auth(\'verification-token\') AND u."emailVerificationToken" = zenith_rls.auth_value())))\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.auth_api_user(row_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.auth(\'api-prefix\') AND EXISTS (SELECT 1 FROM public.api_keys k WHERE k."userId" = row_id AND k."keyPrefix" = zenith_rls.auth_value() AND k."isActive")\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.auth_api_project(row_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.auth(\'api-prefix\') AND EXISTS (SELECT 1 FROM public.api_keys k WHERE k."projectId" = row_id AND k."keyPrefix" = zenith_rls.auth_value() AND k."isActive")\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.auth_api_matches(row_id uuid, proposed_user uuid, proposed_project uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.auth(\'api-id\') AND row_id::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public.api_keys k WHERE k.id = row_id AND k."userId" = proposed_user AND k."projectId" IS NOT DISTINCT FROM proposed_project)\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.attachment_history_parent(row_id text, project_id text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = project_id AND p."organizationId" = zenith_rls.current_tenant()) AND (NOT EXISTS (SELECT 1 FROM public.attachments a WHERE a.id::text=row_id) OR EXISTS (SELECT 1 FROM public.attachments a WHERE a.id::text=row_id AND (a."projectId"::text = project_id OR EXISTS (SELECT 1 FROM public.issues i WHERE i.id=a."issueId" AND i."projectId"::text=project_id) OR EXISTS (SELECT 1 FROM public.releases r WHERE r.id=a."releaseId" AND r."projectId"::text=project_id) OR EXISTS (SELECT 1 FROM public.sprints s WHERE s.id=a."sprintId" AND s."projectId"::text=project_id) OR EXISTS (SELECT 1 FROM public.comments c JOIN public.issues i ON i.id=c."issueId" WHERE c.id=a."commentId" AND i."projectId"::text=project_id)) AND (a."projectId" IS NULL OR a."projectId"::text = project_id) AND (a."issueId" IS NULL OR EXISTS (SELECT 1 FROM public.issues i WHERE i.id=a."issueId" AND i."projectId"::text=project_id)) AND (a."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public.releases r WHERE r.id=a."releaseId" AND r."projectId"::text=project_id)) AND (a."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public.sprints s WHERE s.id=a."sprintId" AND s."projectId"::text=project_id)) AND (a."commentId" IS NULL OR EXISTS (SELECT 1 FROM public.comments c JOIN public.issues i ON i.id=c."issueId" WHERE c.id=a."commentId" AND i."projectId"::text=project_id))))\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.increment_system_template_usage(row_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nBEGIN\n  IF zenith_rls.current_tenant() IS NULL THEN RAISE EXCEPTION \'Tenant transaction required\' USING ERRCODE = \'42501\'; END IF;\n  UPDATE public.project_templates SET "usageCount" = "usageCount" + 1 WHERE id = row_id AND "isSystemTemplate" AND "createdBy" IS NULL;\nEND\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.role_parent(row_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.roles r WHERE r.id = row_id AND (r."organizationId" = zenith_rls.current_tenant() OR (r."organizationId" IS NULL AND r."isSystemRole")))\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.issue_parent(row_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.issues i JOIN public.projects p ON p.id = i."projectId" WHERE i.id = row_id AND p."organizationId" = zenith_rls.current_tenant() AND (i."statusId" IS NULL OR EXISTS (SELECT 1 FROM public.workflow_statuses s WHERE s.id = i."statusId")))\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.workflow_parent(row_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.workflows w JOIN public.projects p ON p.id = w."projectId" WHERE w.id = row_id AND w."organizationId" = zenith_rls.current_tenant() AND p."organizationId" = zenith_rls.current_tenant())\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.api_rotated_key(row_id uuid, user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.api_keys k JOIN public.users u ON u.id = k."userId" WHERE k.id = row_id AND k."userId" = user_id AND u."organizationId" = zenith_rls.current_tenant() AND (k."projectId" IS NULL OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = k."projectId" AND p."organizationId" = zenith_rls.current_tenant())))\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.release_parent(row_id text, project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.releases r JOIN public.projects p ON p.id = r."projectId" WHERE r.id::text = row_id AND r."projectId" = project_id AND p."organizationId" = zenith_rls.current_tenant())\n$function$',
    );
    await queryRunner.query(
      'CREATE FUNCTION zenith_rls.ip_parent(row_id text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $function$\nSELECT zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.ip_access_rules r WHERE r.id::text = row_id AND r."organizationId" = zenith_rls.current_tenant())\n$function$',
    );
    const catalog = JSON.parse(C2_REFERENCE_CATALOG) as {
      roles: Array<{
        permissions: string[];
        legacyEnumValue: string;
        name: string;
        description: string;
        color: string;
        sortOrder: number;
      }>;
      templates: Array<Record<string, unknown>>;
    };
    for (const role of catalog.roles) {
      for (const key of role.permissions) {
        const [resource, action] = key.split(':');
        await queryRunner.query(
          'INSERT INTO public.permissions (resource, action, description) SELECT $1::varchar, $2::varchar, $3::varchar WHERE NOT EXISTS (SELECT 1 FROM public.permissions WHERE resource = $1 AND action = $2)',
          [resource, action, `${action} ${resource}`],
        );
      }
      await queryRunner.query(
        'INSERT INTO public.roles (name, description, color, "sortOrder", "legacyEnumValue", "isSystemRole") SELECT $1::varchar, $2::varchar, $3::varchar, $4::integer, $5::varchar, true WHERE NOT EXISTS (SELECT 1 FROM public.roles WHERE "legacyEnumValue" = $5 AND "isSystemRole" AND "organizationId" IS NULL)',
        [
          role.name,
          role.description,
          role.color,
          role.sortOrder,
          role.legacyEnumValue,
        ],
      );
      for (const key of role.permissions) {
        const [resource, action] = key.split(':');
        await queryRunner.query(
          'INSERT INTO public.role_permissions ("roleId", "permissionId") SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p WHERE r."legacyEnumValue" = $1 AND r."isSystemRole" AND r."organizationId" IS NULL AND p.resource = $2 AND p.action = $3 AND NOT EXISTS (SELECT 1 FROM public.role_permissions rp WHERE rp."roleId" = r.id AND rp."permissionId" = p.id)',
          [role.legacyEnumValue, resource, action],
        );
      }
    }
    for (const template of catalog.templates) {
      await queryRunner.query(
        'INSERT INTO public.project_templates ("name", "description", "category", "methodology", "templateConfig", "icon", "color", "tags", "industries", "idealTeamSize", "complexity", "features", "matchKeywords", "bestFor") SELECT t."name", t."description", t."category", t."methodology", t."templateConfig", t."icon", t."color", t."tags", t."industries", t."idealTeamSize", t."complexity", t."features", t."matchKeywords", t."bestFor" FROM jsonb_populate_record(NULL::public.project_templates, $1::jsonb) t WHERE NOT EXISTS (SELECT 1 FROM public.project_templates WHERE name = t.name AND "isSystemTemplate" AND "createdBy" IS NULL)',
        [JSON.stringify(template)],
      );
    }
    await queryRunner.query(
      'ALTER TABLE public."access_rule_history" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."access_rule_history" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."access_rule_history" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("access_rule_history"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."access_rule_history" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("access_rule_history"."organizationId" = zenith_rls.current_tenant())) AND ("access_rule_history"."actorId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "access_rule_history"."actorId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."access_rule_history" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("access_rule_history"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("access_rule_history"."organizationId" = zenith_rls.current_tenant())) AND ("access_rule_history"."actorId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "access_rule_history"."actorId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."access_rule_history" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("access_rule_history"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."achievement_progress" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."achievement_progress" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."achievement_progress" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."achievement_progress" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")))) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."achievement_progress" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")))) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."achievement_progress" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId")) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "achievement_progress"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."ai_feedback" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."ai_feedback" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."ai_feedback" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("ai_feedback"."tenantId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."ai_feedback" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("ai_feedback"."tenantId" = zenith_rls.current_tenant())) AND ("ai_feedback"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ai_feedback"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."ai_feedback" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("ai_feedback"."tenantId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("ai_feedback"."tenantId" = zenith_rls.current_tenant())) AND ("ai_feedback"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ai_feedback"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."ai_feedback" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("ai_feedback"."tenantId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."ai_prediction_logs" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."ai_prediction_logs" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."ai_prediction_logs" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."ai_prediction_logs" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")))) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."ai_prediction_logs" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")))) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."ai_prediction_logs" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId")) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_prediction_logs"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."ai_suggestions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."ai_suggestions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."ai_suggestions" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."ai_suggestions" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")))) AND ("ai_suggestions"."reviewedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ai_suggestions"."reviewedById")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."ai_suggestions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")))) AND ("ai_suggestions"."reviewedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ai_suggestions"."reviewedById")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."ai_suggestions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId")) AND ("ai_suggestions"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "ai_suggestions"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."api_keys" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."api_keys" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId"))) OR (zenith_rls.auth(\'api-prefix\') AND "api_keys"."keyPrefix" = zenith_rls.auth_value() AND "api_keys"."isActive") OR (zenith_rls.auth(\'api-id\') AND "api_keys"."id"::text = zenith_rls.auth_value()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."api_keys" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")))) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."rotatedToKeyId" IS NULL OR zenith_rls.api_rotated_key("api_keys"."rotatedToKeyId", "api_keys"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."api_keys" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId"))) OR zenith_rls.auth_api_matches("api_keys"."id", "api_keys"."userId", "api_keys"."projectId")) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")))) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."rotatedToKeyId" IS NULL OR zenith_rls.api_rotated_key("api_keys"."rotatedToKeyId", "api_keys"."userId")) OR zenith_rls.auth_api_matches("api_keys"."id", "api_keys"."userId", "api_keys"."projectId"))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."api_keys" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId")) AND ("api_keys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "api_keys"."userId")) AND ("api_keys"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "api_keys"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."attachment_history" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."attachment_history" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."attachment_history" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = "attachment_history"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."attachment_history" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = "attachment_history"."projectId"))) AND ("attachment_history"."performedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "attachment_history"."performedById")) AND zenith_rls.attachment_history_parent("attachment_history"."attachmentId", "attachment_history"."projectId"))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."attachment_history" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = "attachment_history"."projectId"))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = "attachment_history"."projectId"))) AND ("attachment_history"."performedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "attachment_history"."performedById")) AND zenith_rls.attachment_history_parent("attachment_history"."attachmentId", "attachment_history"."projectId"))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."attachment_history" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public.projects p WHERE p.id::text = "attachment_history"."projectId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."attachments" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."attachments" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId") OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId") OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId") OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."attachments" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId") OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId") OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId") OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")))) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."uploaderId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "attachments"."uploaderId")) AND ("attachments"."epicId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id"::text = "attachments"."epicId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."attachments" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId") OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId") OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId") OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId") OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId") OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId") OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")))) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."uploaderId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "attachments"."uploaderId")) AND ("attachments"."epicId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id"::text = "attachments"."epicId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."attachments" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId") OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId") OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId") OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId")) AND ("attachments"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "attachments"."projectId")) AND ("attachments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "attachments"."issueId")) AND ("attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "attachments"."releaseId")) AND ("attachments"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "attachments"."sprintId")) AND ("attachments"."commentId" IS NULL OR EXISTS (SELECT 1 FROM public."comments" AS p WHERE p."id" = "attachments"."commentId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."audit_logs" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."audit_logs" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."audit_logs" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("audit_logs"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."audit_logs" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("audit_logs"."organizationId" = zenith_rls.current_tenant())) AND ("audit_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "audit_logs"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."audit_logs" FOR UPDATE USING ((zenith_rls.current_tenant() IS NOT NULL AND ("audit_logs"."organizationId" = zenith_rls.current_tenant())) AND NOT "audit_logs"."isRetained") WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("audit_logs"."organizationId" = zenith_rls.current_tenant())) AND ("audit_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "audit_logs"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."audit_logs" FOR DELETE USING ((zenith_rls.current_tenant() IS NOT NULL AND ("audit_logs"."organizationId" = zenith_rls.current_tenant())) AND NOT "audit_logs"."isRetained")',
    );
    await queryRunner.query(
      'ALTER TABLE public."automation_rules" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."automation_rules" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."automation_rules" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("automation_rules"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."automation_rules" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("automation_rules"."organizationId" = zenith_rls.current_tenant())) AND ("automation_rules"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "automation_rules"."createdBy")) AND ("automation_rules"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "automation_rules"."organizationId")) AND ("automation_rules"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "automation_rules"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."automation_rules" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("automation_rules"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("automation_rules"."organizationId" = zenith_rls.current_tenant())) AND ("automation_rules"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "automation_rules"."createdBy")) AND ("automation_rules"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "automation_rules"."organizationId")) AND ("automation_rules"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "automation_rules"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."automation_rules" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("automation_rules"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."board_columns" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."board_columns" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."board_columns" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."board_columns" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")))) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."board_columns" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")))) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."board_columns" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId")) AND ("board_columns"."boardId" IS NULL OR EXISTS (SELECT 1 FROM public."boards" AS p WHERE p."id" = "board_columns"."boardId")) AND ("board_columns"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "board_columns"."statusId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."boards" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."boards" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."boards" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."boards" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")))) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."boards" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")))) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."boards" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId")) AND ("boards"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "boards"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."comments" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."comments" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."comments" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."comments" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")))) AND ("comments"."authorId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "comments"."authorId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."comments" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")))) AND ("comments"."authorId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "comments"."authorId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."comments" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId")) AND ("comments"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "comments"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."components" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."components" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."components" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."components" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")))) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."components" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")))) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."components" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId")) AND ("components"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "components"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."custom_field_definitions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."custom_field_definitions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."custom_field_definitions" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("custom_field_definitions"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."custom_field_definitions" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("custom_field_definitions"."organizationId" = zenith_rls.current_tenant())) AND ("custom_field_definitions"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "custom_field_definitions"."organizationId")) AND ("custom_field_definitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "custom_field_definitions"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."custom_field_definitions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("custom_field_definitions"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("custom_field_definitions"."organizationId" = zenith_rls.current_tenant())) AND ("custom_field_definitions"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "custom_field_definitions"."organizationId")) AND ("custom_field_definitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "custom_field_definitions"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."custom_field_definitions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("custom_field_definitions"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."custom_field_values" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."custom_field_values" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."custom_field_values" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId") OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."custom_field_values" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId") OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")))) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."custom_field_values" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId") OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId") OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")))) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."custom_field_values" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId") OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId")) AND ("custom_field_values"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "custom_field_values"."issueId")) AND ("custom_field_values"."fieldId" IS NULL OR EXISTS (SELECT 1 FROM public."custom_field_definitions" AS p WHERE p."id" = "custom_field_values"."fieldId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."deployment_webhooks" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."deployment_webhooks" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."deployment_webhooks" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."deployment_webhooks" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")))) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."deployment_webhooks" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")))) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."deployment_webhooks" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId")) AND ("deployment_webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "deployment_webhooks"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."document_segments" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."document_segments" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."document_segments" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."document_segments" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")))) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."document_segments" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")))) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."document_segments" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId")) AND ("document_segments"."documentId" IS NULL OR EXISTS (SELECT 1 FROM public."documents" AS p WHERE p."id" = "document_segments"."documentId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."documents" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."documents" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."documents" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."documents" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")))) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."documents" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")))) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."documents" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId")) AND ("documents"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "documents"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."external_data" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."external_data" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."external_data" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."external_data" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")))) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."external_data" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")))) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."external_data" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId")) AND ("external_data"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "external_data"."integrationId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."integration_sync_logs" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."integration_sync_logs" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."integration_sync_logs" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."integration_sync_logs" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")))) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."integration_sync_logs" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")))) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."integration_sync_logs" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId")) AND ("integration_sync_logs"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "integration_sync_logs"."integrationId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."integrations" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."integrations" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."integrations" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("integrations"."organizationId" = zenith_rls.current_tenant()::text))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."integrations" FOR INSERT WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND ("integrations"."organizationId" = zenith_rls.current_tenant()::text))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."integrations" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("integrations"."organizationId" = zenith_rls.current_tenant()::text)) WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND ("integrations"."organizationId" = zenith_rls.current_tenant()::text))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."integrations" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("integrations"."organizationId" = zenith_rls.current_tenant()::text))',
    );
    await queryRunner.query(
      'ALTER TABLE public."invites" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."invites" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."invites" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."invites" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")))) AND ("invites"."inviteeId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "invites"."inviteeId")) AND ("invites"."inviterId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "invites"."inviterId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."invites" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")))) AND ("invites"."inviteeId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "invites"."inviteeId")) AND ("invites"."inviterId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "invites"."inviterId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."invites" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId")) AND ("invites"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id"::text = "invites"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."ip_access_rules" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."ip_access_rules" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("ip_access_rules"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."ip_access_rules" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("ip_access_rules"."organizationId" = zenith_rls.current_tenant())) AND ("ip_access_rules"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ip_access_rules"."createdBy")) AND ("ip_access_rules"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ip_access_rules"."userId")) AND ("ip_access_rules"."parentRuleId" IS NULL OR zenith_rls.ip_parent("ip_access_rules"."parentRuleId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."ip_access_rules" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("ip_access_rules"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("ip_access_rules"."organizationId" = zenith_rls.current_tenant())) AND ("ip_access_rules"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ip_access_rules"."createdBy")) AND ("ip_access_rules"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "ip_access_rules"."userId")) AND ("ip_access_rules"."parentRuleId" IS NULL OR zenith_rls.ip_parent("ip_access_rules"."parentRuleId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."ip_access_rules" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("ip_access_rules"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_components" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_components" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."issue_components" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."issue_components" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")))) AND ("issue_components"."componentId" IS NULL OR EXISTS (SELECT 1 FROM public."components" AS p WHERE p."id" = "issue_components"."componentId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."issue_components" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")))) AND ("issue_components"."componentId" IS NULL OR EXISTS (SELECT 1 FROM public."components" AS p WHERE p."id" = "issue_components"."componentId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."issue_components" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId")) AND ("issue_components"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_components"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_labels" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_labels" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."issue_labels" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."issue_labels" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")))) AND ("issue_labels"."labelId" IS NULL OR EXISTS (SELECT 1 FROM public."labels" AS p WHERE p."id" = "issue_labels"."labelId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."issue_labels" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")))) AND ("issue_labels"."labelId" IS NULL OR EXISTS (SELECT 1 FROM public."labels" AS p WHERE p."id" = "issue_labels"."labelId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."issue_labels" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId")) AND ("issue_labels"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_labels"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_links" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_links" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."issue_links" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."issue_links" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")))) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."issue_links" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")))) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."issue_links" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId")) AND ("issue_links"."sourceIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."sourceIssueId")) AND ("issue_links"."targetIssueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_links"."targetIssueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_releases" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."issue_releases" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."issue_releases" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."issue_releases" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")))) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."issue_releases" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")))) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."issue_releases" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId")) AND ("issue_releases"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "issue_releases"."releaseId")) AND ("issue_releases"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "issue_releases"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."issues" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."issues" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId"))) OR (zenith_rls.auth(\'heartbeat\') AND "issues"."id"::text = zenith_rls.auth_value() AND "issues"."projectId" = zenith_rls.auth_aux_uuid(1) AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = "issues"."projectId" AND p."organizationId" = zenith_rls.auth_aux_uuid(2))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."issues" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")))) AND ("issues"."reporterId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "issues"."reporterId")) AND ("issues"."parentId" IS NULL OR zenith_rls.issue_parent("issues"."parentId")) AND ("issues"."assigneeId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "issues"."assigneeId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."issues" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")))) AND ("issues"."reporterId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "issues"."reporterId")) AND ("issues"."parentId" IS NULL OR zenith_rls.issue_parent("issues"."parentId")) AND ("issues"."assigneeId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "issues"."assigneeId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."issues" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId")) AND ("issues"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "issues"."projectId")) AND ("issues"."statusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "issues"."statusId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."labels" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."labels" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."labels" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."labels" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")))) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."labels" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")))) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."labels" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId")) AND ("labels"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "labels"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."login_history" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."login_history" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."login_history" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ("login_history"."organizationId" = zenith_rls.current_tenant())) OR (zenith_rls.auth(\'user-id\') AND "login_history"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId") AND "login_history"."organizationId" IS NOT DISTINCT FROM (SELECT p."organizationId" FROM public.users p WHERE p.id = "login_history"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."login_history" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ("login_history"."organizationId" = zenith_rls.current_tenant())) AND ("login_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "login_history"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId") AND "login_history"."organizationId" IS NOT DISTINCT FROM (SELECT p."organizationId" FROM public.users p WHERE p.id = "login_history"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."login_history" FOR UPDATE USING ((zenith_rls.current_tenant() IS NOT NULL AND ("login_history"."organizationId" = zenith_rls.current_tenant())) OR (zenith_rls.auth(\'user-id\') AND "login_history"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId") AND "login_history"."organizationId" IS NOT DISTINCT FROM (SELECT p."organizationId" FROM public.users p WHERE p.id = "login_history"."userId"))) WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ("login_history"."organizationId" = zenith_rls.current_tenant())) AND ("login_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "login_history"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId") AND "login_history"."organizationId" IS NOT DISTINCT FROM (SELECT p."organizationId" FROM public.users p WHERE p.id = "login_history"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."login_history" FOR DELETE USING ((zenith_rls.current_tenant() IS NOT NULL AND ("login_history"."organizationId" = zenith_rls.current_tenant())) OR (zenith_rls.auth(\'user-id\') AND "login_history"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "login_history"."userId") AND "login_history"."organizationId" IS NOT DISTINCT FROM (SELECT p."organizationId" FROM public.users p WHERE p.id = "login_history"."userId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."notifications" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."notifications" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."notifications" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."notifications" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")))) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."notifications" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")))) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."notifications" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId")) AND ("notifications"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "notifications"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."onboarding_progress" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."onboarding_progress" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."onboarding_progress" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId")) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")))) OR (zenith_rls.auth(\'registration\') AND "onboarding_progress"."userId"::text = zenith_rls.auth_value() AND "onboarding_progress"."projectId" IS NULL))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."onboarding_progress" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId")) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")))) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId"))) OR (zenith_rls.auth(\'registration\') AND "onboarding_progress"."userId"::text = zenith_rls.auth_value() AND "onboarding_progress"."projectId" IS NULL))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."onboarding_progress" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId")) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId")) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")))) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."onboarding_progress" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId")) AND ("onboarding_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "onboarding_progress"."userId")) AND ("onboarding_progress"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "onboarding_progress"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."organization_invitations" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."organization_invitations" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."organization_invitations" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("organization_invitations"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."organization_invitations" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("organization_invitations"."organizationId" = zenith_rls.current_tenant())) AND ("organization_invitations"."invitedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "organization_invitations"."invitedById")) AND ("organization_invitations"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "organization_invitations"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."organization_invitations" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("organization_invitations"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("organization_invitations"."organizationId" = zenith_rls.current_tenant())) AND ("organization_invitations"."invitedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "organization_invitations"."invitedById")) AND ("organization_invitations"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "organization_invitations"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."organization_invitations" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("organization_invitations"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."organization_settings" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."organization_settings" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."organization_settings" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("organization_settings"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."organization_settings" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("organization_settings"."organizationId" = zenith_rls.current_tenant())) AND ("organization_settings"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "organization_settings"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."organization_settings" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("organization_settings"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("organization_settings"."organizationId" = zenith_rls.current_tenant())) AND ("organization_settings"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "organization_settings"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."organization_settings" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("organization_settings"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."organizations" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."organizations" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."organizations" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ("organizations"."id" = zenith_rls.current_tenant())) OR (zenith_rls.auth(\'registration\') AND "organizations"."id" = zenith_rls.auth_aux_uuid(1)))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."organizations" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("organizations"."id" = zenith_rls.current_tenant())) OR (zenith_rls.auth(\'registration\') AND "organizations"."id" = zenith_rls.auth_aux_uuid(1)))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."organizations" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("organizations"."id" = zenith_rls.current_tenant())) WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND ("organizations"."id" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."organizations" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("organizations"."id" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."preference_history" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."preference_history" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."preference_history" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."preference_history" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")))) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."preference_history" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")))) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."preference_history" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId")) AND ("preference_history"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "preference_history"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_access_settings" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_access_settings" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."project_access_settings" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."project_access_settings" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")))) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."project_access_settings" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")))) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."project_access_settings" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId")) AND ("project_access_settings"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_access_settings"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_members" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_members" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."project_members" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId") OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."project_members" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId") OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")))) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."project_members" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId") OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId") OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")))) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."project_members" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId") OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId")) AND ("project_members"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_members"."projectId")) AND ("project_members"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_members"."userId")) AND ("project_members"."roleId" IS NULL OR EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "project_members"."roleId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_metrics" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_metrics" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."project_metrics" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("project_metrics"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."project_metrics" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("project_metrics"."organizationId" = zenith_rls.current_tenant())) AND ("project_metrics"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_metrics"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."project_metrics" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("project_metrics"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("project_metrics"."organizationId" = zenith_rls.current_tenant())) AND ("project_metrics"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_metrics"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."project_metrics" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("project_metrics"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_security_policies" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_security_policies" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."project_security_policies" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."project_security_policies" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")))) AND ("project_security_policies"."updatedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_security_policies"."updatedById")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."project_security_policies" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")))) AND ("project_security_policies"."updatedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "project_security_policies"."updatedById")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."project_security_policies" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId")) AND ("project_security_policies"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "project_security_policies"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."project_templates" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."project_templates" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND (NOT "project_templates"."isSystemTemplate" AND EXISTS (SELECT 1 FROM public.users p WHERE p.id::text = "project_templates"."createdBy"))) OR ("project_templates"."isSystemTemplate" AND "project_templates"."createdBy" IS NULL))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."project_templates" FOR INSERT WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND (NOT "project_templates"."isSystemTemplate" AND EXISTS (SELECT 1 FROM public.users p WHERE p.id::text = "project_templates"."createdBy")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."project_templates" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND (NOT "project_templates"."isSystemTemplate" AND EXISTS (SELECT 1 FROM public.users p WHERE p.id::text = "project_templates"."createdBy"))) WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND (NOT "project_templates"."isSystemTemplate" AND EXISTS (SELECT 1 FROM public.users p WHERE p.id::text = "project_templates"."createdBy")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."project_templates" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND (NOT "project_templates"."isSystemTemplate" AND EXISTS (SELECT 1 FROM public.users p WHERE p.id::text = "project_templates"."createdBy")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."projects" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."projects" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."projects" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("projects"."organizationId" = zenith_rls.current_tenant()) OR zenith_rls.auth_api_project("projects"."id") OR (zenith_rls.auth(\'heartbeat\') AND "projects"."id" = zenith_rls.auth_aux_uuid(1) AND "projects"."organizationId" = zenith_rls.auth_aux_uuid(2)))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."projects" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("projects"."organizationId" = zenith_rls.current_tenant())) AND ("projects"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "projects"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."projects" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("projects"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("projects"."organizationId" = zenith_rls.current_tenant())) AND ("projects"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "projects"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."projects" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("projects"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."release_attachments" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."release_attachments" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."release_attachments" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."release_attachments" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")))) AND ("release_attachments"."uploaderId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "release_attachments"."uploaderId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."release_attachments" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")))) AND ("release_attachments"."uploaderId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "release_attachments"."uploaderId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."release_attachments" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId")) AND ("release_attachments"."releaseId" IS NULL OR EXISTS (SELECT 1 FROM public."releases" AS p WHERE p."id" = "release_attachments"."releaseId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."releases" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."releases" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."releases" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")))) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."rollbackFromId" IS NULL OR zenith_rls.release_parent("releases"."rollbackFromId", "releases"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."releases" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")))) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."rollbackFromId" IS NULL OR zenith_rls.release_parent("releases"."rollbackFromId", "releases"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."releases" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId")) AND ("releases"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "releases"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."resource_allocations" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."resource_allocations" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."resource_allocations" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."resource_allocations" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")))) AND ("resource_allocations"."createdById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."createdById")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."userCapacityId" IS NULL OR EXISTS (SELECT 1 FROM public."user_capacity" AS p WHERE p."id" = "resource_allocations"."userCapacityId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."resource_allocations" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")))) AND ("resource_allocations"."createdById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."createdById")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."userCapacityId" IS NULL OR EXISTS (SELECT 1 FROM public."user_capacity" AS p WHERE p."id" = "resource_allocations"."userCapacityId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."resource_allocations" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId")) AND ("resource_allocations"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_allocations"."userId")) AND ("resource_allocations"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_allocations"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."resource_conflicts" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."resource_conflicts" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."resource_conflicts" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."resource_conflicts" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")))) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."resolvedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."resolvedById")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."resource_conflicts" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")))) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."resolvedById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."resolvedById")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."resource_conflicts" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId")) AND ("resource_conflicts"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "resource_conflicts"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."resource_forecasts" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."resource_forecasts" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."resource_forecasts" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."resource_forecasts" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")))) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."resource_forecasts" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")))) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."resource_forecasts" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId")) AND ("resource_forecasts"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "resource_forecasts"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."revisions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."revisions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."revisions" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND (("revisions"."entityType" = \'Project\' AND EXISTS (SELECT 1 FROM public."projects" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Issue\' AND EXISTS (SELECT 1 FROM public."issues" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Sprint\' AND EXISTS (SELECT 1 FROM public."sprints" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Board\' AND EXISTS (SELECT 1 FROM public."boards" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Release\' AND EXISTS (SELECT 1 FROM public."releases" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Label\' AND EXISTS (SELECT 1 FROM public."labels" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Component\' AND EXISTS (SELECT 1 FROM public."components" p WHERE p.id::text = "revisions"."entityId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."revisions" FOR INSERT WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND (("revisions"."entityType" = \'Project\' AND EXISTS (SELECT 1 FROM public."projects" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Issue\' AND EXISTS (SELECT 1 FROM public."issues" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Sprint\' AND EXISTS (SELECT 1 FROM public."sprints" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Board\' AND EXISTS (SELECT 1 FROM public."boards" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Release\' AND EXISTS (SELECT 1 FROM public."releases" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Label\' AND EXISTS (SELECT 1 FROM public."labels" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Component\' AND EXISTS (SELECT 1 FROM public."components" p WHERE p.id::text = "revisions"."entityId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."revisions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND (("revisions"."entityType" = \'Project\' AND EXISTS (SELECT 1 FROM public."projects" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Issue\' AND EXISTS (SELECT 1 FROM public."issues" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Sprint\' AND EXISTS (SELECT 1 FROM public."sprints" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Board\' AND EXISTS (SELECT 1 FROM public."boards" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Release\' AND EXISTS (SELECT 1 FROM public."releases" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Label\' AND EXISTS (SELECT 1 FROM public."labels" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Component\' AND EXISTS (SELECT 1 FROM public."components" p WHERE p.id::text = "revisions"."entityId")))) WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND (("revisions"."entityType" = \'Project\' AND EXISTS (SELECT 1 FROM public."projects" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Issue\' AND EXISTS (SELECT 1 FROM public."issues" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Sprint\' AND EXISTS (SELECT 1 FROM public."sprints" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Board\' AND EXISTS (SELECT 1 FROM public."boards" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Release\' AND EXISTS (SELECT 1 FROM public."releases" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Label\' AND EXISTS (SELECT 1 FROM public."labels" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Component\' AND EXISTS (SELECT 1 FROM public."components" p WHERE p.id::text = "revisions"."entityId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."revisions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND (("revisions"."entityType" = \'Project\' AND EXISTS (SELECT 1 FROM public."projects" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Issue\' AND EXISTS (SELECT 1 FROM public."issues" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Sprint\' AND EXISTS (SELECT 1 FROM public."sprints" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Board\' AND EXISTS (SELECT 1 FROM public."boards" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Release\' AND EXISTS (SELECT 1 FROM public."releases" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Label\' AND EXISTS (SELECT 1 FROM public."labels" p WHERE p.id::text = "revisions"."entityId")) OR ("revisions"."entityType" = \'Component\' AND EXISTS (SELECT 1 FROM public."components" p WHERE p.id::text = "revisions"."entityId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."role_permissions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."role_permissions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."role_permissions" FOR SELECT USING (EXISTS (SELECT 1 FROM public."roles" AS p WHERE p."id" = "role_permissions"."roleId"))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."role_permissions" FOR INSERT WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.roles p WHERE p.id = "role_permissions"."roleId" AND p."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."role_permissions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.roles p WHERE p.id = "role_permissions"."roleId" AND p."organizationId" = zenith_rls.current_tenant())) WITH CHECK (zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.roles p WHERE p.id = "role_permissions"."roleId" AND p."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."role_permissions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND EXISTS (SELECT 1 FROM public.roles p WHERE p.id = "role_permissions"."roleId" AND p."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."roles" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."roles" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ("roles"."organizationId" = zenith_rls.current_tenant())) OR ("roles"."organizationId" IS NULL AND "roles"."isSystemRole"))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."roles" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ("roles"."organizationId" = zenith_rls.current_tenant())) AND ("roles"."parentRoleId" IS NULL OR zenith_rls.role_parent("roles"."parentRoleId"))) AND NOT "roles"."isSystemRole")',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."roles" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("roles"."organizationId" = zenith_rls.current_tenant()) AND NOT "roles"."isSystemRole") WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ("roles"."organizationId" = zenith_rls.current_tenant())) AND ("roles"."parentRoleId" IS NULL OR zenith_rls.role_parent("roles"."parentRoleId"))) AND NOT "roles"."isSystemRole")',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."roles" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("roles"."organizationId" = zenith_rls.current_tenant()) AND NOT "roles"."isSystemRole")',
    );
    await queryRunner.query(
      'ALTER TABLE public."saml_configs" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."saml_configs" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."saml_configs" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("saml_configs"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."saml_configs" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("saml_configs"."organizationId" = zenith_rls.current_tenant())) AND ("saml_configs"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "saml_configs"."organizationId")) AND ("saml_configs"."createdById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "saml_configs"."createdById")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."saml_configs" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("saml_configs"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("saml_configs"."organizationId" = zenith_rls.current_tenant())) AND ("saml_configs"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "saml_configs"."organizationId")) AND ("saml_configs"."createdById" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "saml_configs"."createdById")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."saml_configs" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("saml_configs"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."satisfaction_metrics" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."satisfaction_metrics" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."satisfaction_metrics" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."satisfaction_metrics" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")))) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."satisfaction_metrics" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")))) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."satisfaction_metrics" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId")) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_metrics"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."satisfaction_surveys" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."satisfaction_surveys" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."satisfaction_surveys" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."satisfaction_surveys" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")))) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."satisfaction_surveys" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")))) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."satisfaction_surveys" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId")) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id"::text = "satisfaction_surveys"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."search_analytics" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."search_analytics" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."search_analytics" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("search_analytics"."orgId" = zenith_rls.current_tenant() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."search_analytics" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("search_analytics"."orgId" = zenith_rls.current_tenant() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId"))) AND ("search_analytics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."search_analytics" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("search_analytics"."orgId" = zenith_rls.current_tenant() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId"))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("search_analytics"."orgId" = zenith_rls.current_tenant() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId"))) AND ("search_analytics"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."search_analytics" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("search_analytics"."orgId" = zenith_rls.current_tenant() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "search_analytics"."userId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."search_index" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."search_index" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."search_index" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."search_index" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")))) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."search_index" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")))) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."search_index" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId")) AND ("search_index"."integrationId" IS NULL OR EXISTS (SELECT 1 FROM public."integrations" AS p WHERE p."id" = "search_index"."integrationId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."sessions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."sessions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."sessions" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."sessions" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")))) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."sessions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")))) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."sessions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId")) AND ("sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "sessions"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."skill_matrix" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."skill_matrix" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."skill_matrix" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."skill_matrix" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")))) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."skill_matrix" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")))) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."skill_matrix" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId")) AND ("skill_matrix"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "skill_matrix"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."sprint_issues" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."sprint_issues" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."sprint_issues" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."sprint_issues" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")))) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."sprint_issues" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")))) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."sprint_issues" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId")) AND ("sprint_issues"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_issues"."sprintId")) AND ("sprint_issues"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "sprint_issues"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."sprint_snapshots" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."sprint_snapshots" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."sprint_snapshots" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."sprint_snapshots" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")))) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."sprint_snapshots" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")))) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."sprint_snapshots" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId")) AND ("sprint_snapshots"."sprintId" IS NULL OR EXISTS (SELECT 1 FROM public."sprints" AS p WHERE p."id" = "sprint_snapshots"."sprintId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."sprints" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."sprints" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."sprints" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."sprints" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")))) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."sprints" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")))) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."sprints" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId")) AND ("sprints"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "sprints"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."telemetry_daily_metrics" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."telemetry_daily_metrics" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."telemetry_daily_metrics" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("telemetry_daily_metrics"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."telemetry_daily_metrics" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("telemetry_daily_metrics"."organizationId" = zenith_rls.current_tenant())) AND ("telemetry_daily_metrics"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "telemetry_daily_metrics"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."telemetry_daily_metrics" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("telemetry_daily_metrics"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("telemetry_daily_metrics"."organizationId" = zenith_rls.current_tenant())) AND ("telemetry_daily_metrics"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "telemetry_daily_metrics"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."telemetry_daily_metrics" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("telemetry_daily_metrics"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."two_factor_auth" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."two_factor_auth" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."two_factor_auth" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "two_factor_auth"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."two_factor_auth" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "two_factor_auth"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."two_factor_auth" FOR UPDATE USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "two_factor_auth"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId"))) WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "two_factor_auth"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."two_factor_auth" FOR DELETE USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")) AND ("two_factor_auth"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "two_factor_auth"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "two_factor_auth"."userId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."usage_records" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."usage_records" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."usage_records" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("usage_records"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."usage_records" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("usage_records"."organizationId" = zenith_rls.current_tenant())) AND ("usage_records"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "usage_records"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."usage_records" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("usage_records"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("usage_records"."organizationId" = zenith_rls.current_tenant())) AND ("usage_records"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "usage_records"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."usage_records" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("usage_records"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_achievements" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_achievements" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."user_achievements" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."user_achievements" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")))) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."user_achievements" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")))) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."user_achievements" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId")) AND ("user_achievements"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_achievements"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_capacity" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_capacity" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."user_capacity" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."user_capacity" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")))) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."user_capacity" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")))) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."user_capacity" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId")) AND ("user_capacity"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_capacity"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_preferences" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_preferences" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."user_preferences" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."user_preferences" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")))) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."user_preferences" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")))) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."user_preferences" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId")) AND ("user_preferences"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_preferences"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_security_settings" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_security_settings" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."user_security_settings" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "user_security_settings"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."user_security_settings" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "user_security_settings"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."user_security_settings" FOR UPDATE USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "user_security_settings"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId"))) WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "user_security_settings"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."user_security_settings" FOR DELETE USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")) AND ("user_security_settings"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "user_security_settings"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_security_settings"."userId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_sessions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."user_sessions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."user_sessions" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "user_sessions"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) OR (zenith_rls.auth(\'session-id\') AND "user_sessions"."id"::text = zenith_rls.auth_value()) OR (zenith_rls.auth(\'session-token\') AND "user_sessions"."tokenHash" = zenith_rls.auth_value()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."user_sessions" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "user_sessions"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."user_sessions" FOR UPDATE USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "user_sessions"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) OR (zenith_rls.auth(\'session-token\') AND "user_sessions"."tokenHash" = zenith_rls.auth_value())) WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId"))) OR (zenith_rls.auth(\'user-id\') AND "user_sessions"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) OR (zenith_rls.auth(\'session-token\') AND "user_sessions"."tokenHash" = zenith_rls.auth_value()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."user_sessions" FOR DELETE USING ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")) AND ("user_sessions"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))) OR (zenith_rls.auth(\'user-id\') AND "user_sessions"."userId"::text = zenith_rls.auth_value() AND EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "user_sessions"."userId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."users" FOR SELECT USING ((zenith_rls.current_tenant() IS NOT NULL AND ("users"."organizationId" = zenith_rls.current_tenant())) OR ((zenith_rls.auth(\'user-id\') AND "users"."id"::text = zenith_rls.auth_value()) OR (zenith_rls.auth(\'user-email\') AND "users"."email" = zenith_rls.auth_value()) OR (zenith_rls.auth(\'verification-token\') AND "users"."emailVerificationToken" = zenith_rls.auth_value()) OR zenith_rls.auth_api_user("users"."id")) OR (zenith_rls.auth(\'registration\') AND "users"."id"::text = zenith_rls.auth_value() AND "users"."organizationId" IS NOT DISTINCT FROM zenith_rls.auth_aux_uuid(1)))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."users" FOR INSERT WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ("users"."organizationId" = zenith_rls.current_tenant())) AND ("users"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "users"."organizationId"))) OR (zenith_rls.auth(\'registration\') AND "users"."id"::text = zenith_rls.auth_value() AND "users"."organizationId" IS NOT DISTINCT FROM zenith_rls.auth_aux_uuid(1)))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."users" FOR UPDATE USING ((zenith_rls.current_tenant() IS NOT NULL AND ("users"."organizationId" = zenith_rls.current_tenant())) OR zenith_rls.auth_user_matches("users"."id", "users"."organizationId")) WITH CHECK (((zenith_rls.current_tenant() IS NOT NULL AND ("users"."organizationId" = zenith_rls.current_tenant())) AND ("users"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "users"."organizationId"))) OR zenith_rls.auth_user_matches("users"."id", "users"."organizationId"))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."users" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("users"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."watchers" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."watchers" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."watchers" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."watchers" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")))) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."watchers" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")))) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."watchers" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId") OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId")) AND ("watchers"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "watchers"."userId")) AND ("watchers"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "watchers"."projectId")) AND ("watchers"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "watchers"."issueId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."webhook_logs" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."webhook_logs" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."webhook_logs" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."webhook_logs" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId"))) AND ("webhook_logs"."webhookId" IS NULL OR EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."webhook_logs" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId"))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId"))) AND ("webhook_logs"."webhookId" IS NULL OR EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."webhook_logs" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND (EXISTS (SELECT 1 FROM public."webhooks" AS p WHERE p."id" = "webhook_logs"."webhookId")))',
    );
    await queryRunner.query(
      'ALTER TABLE public."webhooks" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."webhooks" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."webhooks" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."webhooks" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")))) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."webhooks" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")))) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."webhooks" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId")) AND ("webhooks"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "webhooks"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."work_logs" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."work_logs" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."work_logs" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."work_logs" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")))) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."work_logs" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")))) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."work_logs" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId") OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId") OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId")) AND ("work_logs"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "work_logs"."projectId")) AND ("work_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM public."issues" AS p WHERE p."id" = "work_logs"."issueId")) AND ("work_logs"."userId" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "work_logs"."userId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_executions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_executions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."workflow_executions" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."workflow_executions" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")))) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."workflow_executions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")))) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."workflow_executions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId")) AND ("workflow_executions"."workflowId" IS NULL OR EXISTS (SELECT 1 FROM public."workflows" AS p WHERE p."id" = "workflow_executions"."workflowId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_statuses" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_statuses" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."workflow_statuses" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."workflow_statuses" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")))) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."workflow_statuses" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")))) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."workflow_statuses" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId")) AND ("workflow_statuses"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_statuses"."projectId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_templates" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_templates" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."workflow_templates" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("workflow_templates"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."workflow_templates" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("workflow_templates"."organizationId" = zenith_rls.current_tenant())) AND ("workflow_templates"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "workflow_templates"."organizationId")) AND ("workflow_templates"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "workflow_templates"."createdBy")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."workflow_templates" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("workflow_templates"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("workflow_templates"."organizationId" = zenith_rls.current_tenant())) AND ("workflow_templates"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "workflow_templates"."organizationId")) AND ("workflow_templates"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "workflow_templates"."createdBy")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."workflow_templates" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("workflow_templates"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_transitions" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflow_transitions" FORCE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."workflow_transitions" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId"))))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."workflow_transitions" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")))) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."workflow_transitions" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")))) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")))) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."workflow_transitions" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ((EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId") OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId")) AND ("workflow_transitions"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflow_transitions"."projectId")) AND ("workflow_transitions"."fromStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."fromStatusId")) AND ("workflow_transitions"."toStatusId" IS NULL OR EXISTS (SELECT 1 FROM public."workflow_statuses" AS p WHERE p."id" = "workflow_transitions"."toStatusId"))))',
    );
    await queryRunner.query(
      'ALTER TABLE public."workflows" ENABLE ROW LEVEL SECURITY',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_select ON public."workflows" FOR SELECT USING (zenith_rls.current_tenant() IS NOT NULL AND ("workflows"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_insert ON public."workflows" FOR INSERT WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("workflows"."organizationId" = zenith_rls.current_tenant())) AND ("workflows"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "workflows"."createdBy")) AND ("workflows"."parentWorkflowId" IS NULL OR zenith_rls.workflow_parent("workflows"."parentWorkflowId")) AND ("workflows"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflows"."projectId")) AND ("workflows"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "workflows"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_update ON public."workflows" FOR UPDATE USING (zenith_rls.current_tenant() IS NOT NULL AND ("workflows"."organizationId" = zenith_rls.current_tenant())) WITH CHECK ((zenith_rls.current_tenant() IS NOT NULL AND ("workflows"."organizationId" = zenith_rls.current_tenant())) AND ("workflows"."createdBy" IS NULL OR EXISTS (SELECT 1 FROM public."users" AS p WHERE p."id" = "workflows"."createdBy")) AND ("workflows"."parentWorkflowId" IS NULL OR zenith_rls.workflow_parent("workflows"."parentWorkflowId")) AND ("workflows"."projectId" IS NULL OR EXISTS (SELECT 1 FROM public."projects" AS p WHERE p."id" = "workflows"."projectId")) AND ("workflows"."organizationId" IS NULL OR EXISTS (SELECT 1 FROM public."organizations" AS p WHERE p."id" = "workflows"."organizationId")))',
    );
    await queryRunner.query(
      'CREATE POLICY zenith_tenant_delete ON public."workflows" FOR DELETE USING (zenith_rls.current_tenant() IS NOT NULL AND ("workflows"."organizationId" = zenith_rls.current_tenant()))',
    );
    await queryRunner.query(
      'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA zenith_rls FROM PUBLIC',
    );
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Tenant enforcement cannot be removed by rollback; apply an approved forward repair or restore the owned fixture',
      ),
    );
  }
}

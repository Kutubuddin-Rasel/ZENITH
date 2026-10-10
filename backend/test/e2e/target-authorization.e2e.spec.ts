import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { createApplication, withTenantScope } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import { targetFixture } from '../harness/target-authorization.fixture';
import { ProjectSecurityPolicy } from '../../src/projects/entities/project-security-policy.entity';
import { ProjectSecurityPolicyCommandService } from '../../src/projects/services/project-security-policy-command.service';
import {
  PROJECT_MEMBER_COMMAND_TOKEN,
  type IProjectMemberCommand,
  ProjectRole,
} from '../../src/membership';
import { Role } from '../../src/rbac/entities/role.entity';
import { Permission } from '../../src/rbac/entities/permission.entity';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { PERMISSION_ROUTES } from '../../src/core/auth/authorization/permission-routes';

describe('C3 actual target authorization through the registered application', () => {
  let app: NestExpressApplication;
  let f: Awaited<ReturnType<typeof targetFixture>>;
  const get = (path: string, token: string) =>
    request(app.getHttpServer() as App)
      .get(path)
      .set('Authorization', `Bearer ${token}`);
  const patch = (project: string, token: string) =>
    request(app.getHttpServer() as App)
      .patch(`/projects/${project}/security-policy`)
      .set('Authorization', `Bearer ${token}`)
      .send({ require2FA: true });
  const assign = async (roleId: string | null) => {
    await f.db.query(
      'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,$4) ON CONFLICT ("projectId","userId") DO UPDATE SET "roleId"=EXCLUDED."roleId", "roleName"=EXCLUDED."roleName"',
      [f.a1.id, f.viewer.user.id, 'Viewer', roleId],
    );
  };
  beforeAll(async () => {
    app = await createApplication();
    f = await targetFixture(app);
  }, 70000);
  afterAll(async () => {
    await closeSetupDatabase(app);
    await app?.close();
  });

  it('denies an unauthorized absent-policy GET without inserting a policy', async () => {
    const repository = f.db.getRepository(ProjectSecurityPolicy);
    expect(await repository.countBy({ projectId: f.a2.id })).toBe(0);
    await get(`/projects/${f.a2.id}/security-policy`, f.tokens.lead).expect(
      403,
    );
    expect(await repository.countBy({ projectId: f.a2.id })).toBe(0);
  });
  it('returns authorized nonpersisted defaults without lazy initialization', async () => {
    const response = await get(
      `/projects/${f.a1.id}/security-policy`,
      f.tokens.lead,
    ).expect(200);
    expect(response.body).toMatchObject({
      data: {
        projectId: f.a1.id,
        require2FA: false,
        requirePasswordMinLength: 8,
      },
    });
    expect(
      await f.db
        .getRepository(ProjectSecurityPolicy)
        .countBy({ projectId: f.a1.id }),
    ).toBe(0);
  });
  it('denies policy PATCH to a current viewer', async () => {
    await request(app.getHttpServer() as App)
      .patch(`/projects/${f.a1.id}/security-policy`)
      .set('Authorization', `Bearer ${f.tokens.viewer}`)
      .send({ require2FA: true })
      .expect(403);
    expect(
      await f.db
        .getRepository(ProjectSecurityPolicy)
        .countBy({ projectId: f.a1.id }),
    ).toBe(0);
  });
  it('resolves a generic workflow ID to its persisted owning project', async () => {
    const response = await get(
      `/api/workflows/${f.workflows[0].id}`,
      f.tokens.lead,
    ).expect(200);
    expect(response.body).toMatchObject({
      data: { data: { id: f.workflows[0].id, projectId: f.a1.id } },
    });
  });
  it('creates an authorized workflow with trusted persisted actor and organization', async () => {
    const name = `C3 HTTP ${randomUUID()}`;
    const response = await request(app.getHttpServer() as App)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${f.tokens.lead}`)
      .send({
        projectId: f.a1.id,
        name,
        definition: { nodes: [], connections: [] },
      })
      .expect(201);
    expect(response.body).toMatchObject({
      data: {
        data: {
          projectId: f.a1.id,
          createdBy: f.lead.user.id,
          organizationId: f.a1.organizationId,
        },
      },
    });
    const [saved] = await f.db.query<
      Array<{ projectId: string; createdBy: string; organizationId: string }>
    >(
      'SELECT "projectId","createdBy","organizationId" FROM workflows WHERE name=$1',
      [name],
    );
    expect(saved).toEqual({
      projectId: f.a1.id,
      createdBy: f.lead.user.id,
      organizationId: f.a1.organizationId,
    });
    await request(app.getHttpServer() as App)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${f.tokens.lead}`)
      .send({
        projectId: f.a2.id,
        name: `${name} denied`,
        definition: { nodes: [], connections: [] },
      })
      .expect(403);
    expect(
      (
        await f.db.query<Array<{ n: number }>>(
          'SELECT count(*)::int n FROM workflows WHERE name=$1',
          [`${name} denied`],
        )
      )[0].n,
    ).toBe(0);
  });
  it('denies a same-organization non-member workflow read despite a super-admin label', async () => {
    expect(
      (await get(`/api/workflows/${f.workflows[1].id}`, f.tokens.admin)).status,
    ).toBe(403);
  });
  it('denies a forged project query on another same-organization workflow', async () => {
    expect(
      (
        await get(
          `/api/workflows/${f.workflows[1].id}?projectId=${f.a1.id}`,
          f.tokens.lead,
        )
      ).status,
    ).toBe(403);
  });
  it('denies conflicting route project and persisted issue project', async () => {
    expect(
      (
        await get(
          `/projects/${f.a1.id}/issues/${f.issues[1].id}`,
          f.tokens.lead,
        )
      ).status,
    ).toBe(403);
  });
  it('denies a foreign-organization policy target', async () => {
    const response = await get(
      `/projects/${f.b1.id}/security-policy`,
      f.tokens.lead,
    );
    expect([403, 404]).toContain(response.status);
    expect(
      await f.db
        .getRepository(ProjectSecurityPolicy)
        .countBy({ projectId: f.b1.id }),
    ).toBe(0);
  });
  it('contains compliance with a truthful unavailable contract', async () => {
    const response = await get(
      `/projects/${f.a1.id}/security-policy/compliance`,
      f.tokens.lead,
    ).expect(501);
    expect(JSON.stringify(response.body)).toContain('COMPLIANCE_UNAVAILABLE');
    expect(JSON.stringify(response.body)).not.toMatch(
      /totalMembers|compliantMembers|violations/,
    );
  });
  it('enforces policy target authority at the direct command boundary', async () => {
    await withTenantScope(app, f.lead.user, async () => {
      await expect(
        app
          .get(ProjectSecurityPolicyCommandService)
          .update(f.a2.id, f.lead.user.id, { require2FA: true }),
      ).rejects.toMatchObject({ status: 403 });
    });
    expect(
      await f.db
        .getRepository(ProjectSecurityPolicy)
        .countBy({ projectId: f.a2.id }),
    ).toBe(0);
  });
  it('classifies every registered permission handler with its exact server action', () => {
    const reflector = app.get(Reflector),
      modules = app.get(ModulesContainer);
    const seen: string[] = [];
    const registered: Array<Record<string, unknown>> = [];
    for (const module of modules.values())
      for (const wrapper of module.controllers.values()) {
        const controller = wrapper.metatype;
        if (!controller) continue;
        const prototype = controller.prototype as Record<string, unknown>;
        for (const key of Object.getOwnPropertyNames(prototype)) {
          const handler = prototype[key];
          if (
            typeof handler !== 'function' ||
            reflector.get(PATH_METADATA, handler) === undefined ||
            reflector.get(METHOD_METADATA, handler) === undefined
          )
            continue;
          const permission = reflector.getAllAndOverride<string>(
            'require_permission',
            [handler, controller],
          );
          const name = `${controller.name}.${key}`;
          registered.push({
            name,
            method: reflector.get(METHOD_METADATA, handler),
            prefix: reflector.get(PATH_METADATA, controller),
            path: reflector.get(PATH_METADATA, handler),
            declaredPermission: permission ?? null,
            contract: PERMISSION_ROUTES[name] ?? null,
            public:
              reflector.getAllAndOverride<boolean>('isPublic', [
                handler,
                controller,
              ]) ?? false,
          });
          if (!permission) continue;
          const contract = PERMISSION_ROUTES[name];
          expect(contract).toBeDefined();
          expect(contract.permission).toBe(
            permission === 'projects:edit' ? 'projects:update' : permission,
          );
          seen.push(name);
        }
      }
    expect(seen.length).toBeGreaterThan(250);
    if (process.env.ZENITH_EVIDENCE_DIR)
      writeFileSync(
        join(
          process.env.ZENITH_EVIDENCE_DIR,
          `REGISTERED_ROUTES_${process.env.REDIS_KEY_PREFIX?.replaceAll(':', '_') ?? 'c3'}.json`,
        ),
        JSON.stringify(
          { registered, permissionHandlerCount: seen.length },
          null,
          2,
        ),
      );
  });
  it('persists authorized PATCH with the current actor and supports subsequent GET', async () => {
    const response = await patch(f.a1.id, f.tokens.lead);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      data: {
        projectId: f.a1.id,
        require2FA: true,
        updatedById: f.lead.user.id,
      },
    });
    const current = await get(
      `/projects/${f.a1.id}/security-policy`,
      f.tokens.lead,
    );
    expect(current.status).toBe(200);
    expect(current.body).toMatchObject({ data: { require2FA: true } });
  });
  it.each([
    ProjectRole.DEVELOPER,
    ProjectRole.QA,
    ProjectRole.DESIGNER,
    ProjectRole.VIEWER,
    ProjectRole.GUEST,
  ])(
    'denies default %s role policy GET and PATCH without settings',
    async (role) => {
      try {
        await assign(f.roleId(role));
        expect(
          (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
            .status,
        ).toBe(403);
        expect((await patch(f.a1.id, f.tokens.viewer)).status).toBe(403);
      } finally {
        await assign(f.roleId(ProjectRole.VIEWER));
      }
    },
  );
  it.each(['other', 'admin', 'foreign'] as const)(
    'denies policy GET/PATCH to %s without actual project membership',
    async (name) => {
      expect(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens[name]))
          .status,
      ).toBe(403);
      expect((await patch(f.a1.id, f.tokens[name])).status).toBe(403);
    },
  );
  it('allows a custom persisted settings grant and denies both operations after its removal', async () => {
    const permission = await f.db
      .getRepository(Permission)
      .findOneByOrFail({ resource: 'projects', action: 'settings' });
    const role = await f.db.getRepository(Role).save({
      name: 'C3 policy ' + randomUUID(),
      organizationId: f.a1.organizationId,
      permissions: [permission],
    });
    try {
      await assign(role.id);
      expect(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
          .status,
      ).toBe(200);
      expect((await patch(f.a1.id, f.tokens.viewer)).status).toBe(200);
      await f.db.query('DELETE FROM role_permissions WHERE "roleId"=$1', [
        role.id,
      ]);
      expect(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
          .status,
      ).toBe(403);
      expect((await patch(f.a1.id, f.tokens.viewer)).status).toBe(403);
    } finally {
      await assign(f.roleId(ProjectRole.VIEWER));
    }
  });
  it('denies a warm former member after the owning removal command commits', async () => {
    const role = f.roleId(ProjectRole.PROJECT_LEAD);
    try {
      await assign(role);
      expect(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
          .status,
      ).toBe(200);
      await withTenantScope(app, f.lead.user, () =>
        app
          .get<IProjectMemberCommand>(PROJECT_MEMBER_COMMAND_TOKEN)
          .removeMember(f.a1.id, f.viewer.user.id),
      );
      expect(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
          .status,
      ).toBe(403);
      expect((await patch(f.a1.id, f.tokens.viewer)).status).toBe(403);
    } finally {
      await assign(f.roleId(ProjectRole.VIEWER));
    }
  });
  it('uses the new persisted roleId after a real member downgrade', async () => {
    try {
      await assign(f.roleId(ProjectRole.PROJECT_LEAD));
      expect(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
          .status,
      ).toBe(200);
      await withTenantScope(app, f.lead.user, () =>
        app
          .get<IProjectMemberCommand>(PROJECT_MEMBER_COMMAND_TOKEN)
          .updateMemberRole({
            projectId: f.a1.id,
            userId: f.viewer.user.id,
            newRole: ProjectRole.VIEWER,
            actorRole: ProjectRole.PROJECT_LEAD,
          }),
      );
      const [member] = await f.db.query<Array<{ roleId: string }>>(
        'SELECT "roleId" FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.viewer.user.id],
      );
      expect(member.roleId).toBe(f.roleId(ProjectRole.VIEWER));
      expect((await patch(f.a1.id, f.tokens.viewer)).status).toBe(403);
    } finally {
      await assign(f.roleId(ProjectRole.VIEWER));
    }
  });
  it('denies an inactive actor with a previously issued access credential', async () => {
    try {
      await assign(f.roleId(ProjectRole.PROJECT_LEAD));
      await f.db.query('UPDATE users SET "isActive"=false WHERE id=$1', [
        f.viewer.user.id,
      ]);
      expect([401, 403]).toContain(
        (await get(`/projects/${f.a1.id}/security-policy`, f.tokens.viewer))
          .status,
      );
      expect([401, 403]).toContain(
        (await patch(f.a1.id, f.tokens.viewer)).status,
      );
    } finally {
      await f.db.query('UPDATE users SET "isActive"=true WHERE id=$1', [
        f.viewer.user.id,
      ]);
      await assign(f.roleId(ProjectRole.VIEWER));
    }
  });
  it('preserves HTTP denial for a nested workflow context targeting another project', async () => {
    const response = await request(app.getHttpServer() as App)
      .post(`/api/workflows/${f.workflows[0].id}/execute`)
      .set('Authorization', `Bearer ${f.tokens.lead}`)
      .send({
        context: {
          projectId: f.a1.id,
          issueId: f.issues[1].id,
          userId: f.lead.user.id,
          triggerEvent: 'c3',
          triggerData: {},
          variables: {},
        },
      });
    expect(response.status).toBe(403);
    expect(JSON.stringify(response.body)).not.toContain('success":true');
  });
  it('rejects missing and malformed workflow identifiers', async () => {
    expect(
      (await get(`/api/workflows/${randomUUID()}`, f.tokens.lead)).status,
    ).toBe(403);
    expect((await get('/api/workflows/not-a-uuid', f.tokens.lead)).status).toBe(
      403,
    );
  });
});

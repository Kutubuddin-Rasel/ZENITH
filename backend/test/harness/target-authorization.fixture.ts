import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { seedIdentity } from './application';
import { setupDatabase } from './setup-database';
import { TokenService } from '../../src/auth/services/tokens/token.service';
import { User } from '../../src/users/entities/user.entity';
import { Project } from '../../src/projects/entities/project.entity';
import { ProjectMember } from '../../src/membership/entities/project-member.entity';
import { ProjectRole } from '../../src/membership/enums/project-role.enum';
import { Issue } from '../../src/issues/entities/issue.entity';
import { Workflow } from '../../src/workflows/entities/workflow.entity';

export async function targetFixture(app: NestExpressApplication) {
  const db = await setupDatabase(app);
  const runtime = await app
    .get(DataSource)
    .query<Array<{ role: string }>>('SELECT current_user role');
  expect(runtime[0].role).toBe('zenith_c2_app');
  const lead = await seedIdentity(app);
  const other = await seedIdentity(app);
  const viewer = await seedIdentity(app);
  const admin = await seedIdentity(app, true);
  const foreign = await seedIdentity(app);
  for (const identity of [other, viewer, admin]) {
    identity.user.organizationId = lead.organization.id;
    await db.getRepository(User).save(identity.user);
  }
  const roles = await db.query<Array<{ id: string; legacyEnumValue: string }>>(
    'SELECT id, "legacyEnumValue" FROM roles WHERE "isSystemRole"=true',
  );
  const roleId = (name: ProjectRole) => {
    const role = roles.find((r) => r.legacyEnumValue === String(name));
    if (!role) throw new Error(`Canonical fixture role missing: ${name}`);
    return role.id;
  };
  const [a1, a2, b1] = await db.getRepository(Project).save(
    [lead, lead, foreign].map((identity) => ({
      name: `C3 ${randomUUID()}`,
      key: `C3${randomUUID()}`,
      organizationId: identity.organization.id,
    })),
  );
  await db.getRepository(ProjectMember).save([
    {
      projectId: a1.id,
      userId: lead.user.id,
      roleName: ProjectRole.PROJECT_LEAD,
      roleId: roleId(ProjectRole.PROJECT_LEAD),
    },
    {
      projectId: a1.id,
      userId: viewer.user.id,
      roleName: ProjectRole.VIEWER,
      roleId: roleId(ProjectRole.VIEWER),
    },
    {
      projectId: a2.id,
      userId: other.user.id,
      roleName: ProjectRole.PROJECT_LEAD,
      roleId: roleId(ProjectRole.PROJECT_LEAD),
    },
    {
      projectId: b1.id,
      userId: foreign.user.id,
      roleName: ProjectRole.PROJECT_LEAD,
      roleId: roleId(ProjectRole.PROJECT_LEAD),
    },
  ]);
  const issues = await db.getRepository(Issue).save(
    [a1, a2, b1].map((p) => ({
      projectId: p.id,
      title: `C3 ${randomUUID()}`,
    })),
  );
  const workflows = await db.getRepository(Workflow).save(
    [a1, a2, b1].map((p, index) => ({
      projectId: p.id,
      organizationId: p.organizationId,
      name: `C3 workflow ${randomUUID()}`,
      createdBy: [lead, other, foreign][index].user.id,
      definition: { nodes: [], connections: [] },
    })),
  );
  const token = async (identity: typeof lead) =>
    (await app.get(TokenService).issuePair(identity.user)).access_token;
  const tokens = {
    lead: await token(lead),
    other: await token(other),
    viewer: await token(viewer),
    admin: await token(admin),
    foreign: await token(foreign),
  };
  return {
    db,
    lead,
    other,
    viewer,
    admin,
    foreign,
    a1,
    a2,
    b1,
    issues,
    workflows,
    tokens,
    roleId,
  };
}

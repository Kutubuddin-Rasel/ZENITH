import { InjectionToken } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ModulesContainer } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { Role } from '../../src/rbac/entities/role.entity';
import { Permission } from '../../src/rbac/entities/permission.entity';
import { Issue } from '../../src/issues/entities/issue.entity';
import { ProjectRole } from '../../src/membership/enums/project-role.enum';
import { Document } from '../../src/rag/entities/document.entity';
import { DocumentSegment } from '../../src/rag/entities/document-segment.entity';
import { targetFixture } from './target-authorization.fixture';

export async function sensitiveFixture(app: NestExpressApplication) {
  const f = await targetFixture(app);
  const permissionRepo = f.db.getRepository(Permission);
  const permissions = await permissionRepo.find();
  const required = [
    'reports:view',
    'reports:export',
    'resources:view',
    'notifications:view',
    'attachments:view',
  ];
  for (const key of required) {
    if (!permissions.some((p) => `${p.resource}:${p.action}` === key)) {
      const [resource, action] = key.split(':');
      // Fixture-only catalog data: canonical production roles are not broadened.
      permissions.push(
        await permissionRepo.save({
          resource,
          action,
          description: 'C4 disposable reader fixture',
        }),
      );
    }
  }
  const additions = permissions.filter((p) =>
    required.includes(`${p.resource}:${p.action}`),
  );
  expect(additions.map((p) => `${p.resource}:${p.action}`).sort()).toEqual(
    [...required].sort(),
  );
  const canonical = await f.db.getRepository(Role).findOneOrFail({
    where: { id: f.roleId(ProjectRole.PROJECT_LEAD) },
    relations: ['permissions'],
  });
  const role = await f.db.getRepository(Role).save({
    name: `C4 local reader ${randomUUID()}`,
    organizationId: f.a1.organizationId,
    isSystemRole: false,
    permissions: [
      ...new Map(
        [...canonical.permissions, ...additions].map((p) => [p.id, p]),
      ).values(),
    ],
  });
  const lower = await f.db.getRepository(Role).save({
    name: `C4 project-only ${randomUUID()}`,
    organizationId: f.a1.organizationId,
    isSystemRole: false,
    permissions: permissions.filter(
      (p) => p.resource === 'projects' && p.action === 'view',
    ),
  });
  const assign = async (userId: string, roleId = role.id) => {
    await f.db.query(
      'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,$4) ON CONFLICT ("projectId","userId") DO UPDATE SET "roleId"=EXCLUDED."roleId"',
      [f.a1.id, userId, 'ProjectLead', roleId],
    );
  };
  await assign(f.lead.user.id);
  await assign(f.viewer.user.id);
  const [category] = await f.db.query<Array<{ id: string }>>(
    'SELECT id FROM workflow_categories LIMIT 1',
  );
  const boards: string[] = [],
    columns: string[] = [],
    statuses: string[] = [];
  for (const [i, project] of [f.a1, f.a2, f.b1].entries()) {
    const [board] = await f.db.query<Array<{ id: string }>>(
      'INSERT INTO boards ("projectId",name) VALUES ($1,$2) RETURNING id',
      [project.id, `C4 board ${i}`],
    );
    const [status] = await f.db.query<Array<{ id: string }>>(
      'INSERT INTO workflow_statuses ("projectId","categoryId",name) VALUES ($1,$2,$3) RETURNING id',
      [project.id, category.id, `C4 status ${i}`],
    );
    const [column] = await f.db.query<Array<{ id: string }>>(
      'INSERT INTO board_columns ("boardId","statusId",name) VALUES ($1,$2,$3) RETURNING id',
      [board.id, status.id, 'backlog'],
    );
    await f.db.query(
      'UPDATE issues SET title=$2::text,"statusId"=$3,"searchVector"=to_tsvector(\'english\',$2::text) WHERE id=$1',
      [f.issues[i].id, `Cfourneedle ${i} private synthetic`, status.id],
    );
    boards.push(board.id);
    columns.push(column.id);
    statuses.push(status.id);
  }
  const allowed: string[] = [f.issues[0].id];
  for (let i = 1; i < 3; i++) {
    const issue = await f.db.getRepository(Issue).save({
      projectId: f.a1.id,
      title: `Cfourneedle allowed ${i}`,
      statusId: statuses[0],
    });
    await f.db.query(
      'UPDATE issues SET "searchVector"=to_tsvector(\'english\',$2::text) WHERE id=$1',
      [issue.id, issue.title],
    );
    allowed.push(issue.id);
  }
  const archived = await f.db.getRepository(Issue).save({
    projectId: f.a1.id,
    title: 'Cfourneedle archived secret',
    isArchived: true,
  });
  await f.db.query(
    'UPDATE issues SET "searchVector"=to_tsvector(\'english\',$2::text) WHERE id=$1',
    [archived.id, archived.title],
  );
  const documents = await f.db.getRepository(Document).save(
    [f.a1, f.a2, f.b1, f.a1].map((project, i) => ({
      projectId: project.id,
      path: `c4-private-${i}-${randomUUID()}.txt`,
      hash: `c4-${i}`,
    })),
  );
  const segments = await f.db.getRepository(DocumentSegment).save(
    documents.map((document, i) => ({
      documentId: document.id,
      content: `C4 private segment ${i}`,
      embedding: [0.1, 0.2],
      metadata: { projectId: document.projectId, documentId: document.id },
    })),
  );
  const [forecast] = await f.db.query<Array<{ id: string }>>(
    'INSERT INTO resource_forecasts ("projectId","forecastDate","resourceNeeds","predictedAllocations","assumptions","expiresAt") VALUES ($1,CURRENT_DATE,$2,$3,$4,NOW()+INTERVAL \'1 day\') RETURNING id',
    [f.a1.id, JSON.stringify({ synthetic: 2 }), '{}', '{}'],
  );
  const remove = (userId: string) =>
    f.db.query(
      'DELETE FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
      [f.a1.id, userId],
    );
  return {
    ...f,
    role,
    lower,
    assign,
    remove,
    boards,
    columns,
    statuses,
    allowed,
    archived: archived.id,
    documents,
    segments,
    forecast: forecast.id,
  };
}

export function barrier() {
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>((resolve) => {
    enter = resolve;
  });
  const resumed = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    entered,
    release,
    pause: async () => {
      enter();
      await resumed;
    },
  };
}

/** Inspect the real registered provider without exporting module internals. */
export function registeredProvider<T>(
  app: NestExpressApplication,
  name: string,
): T {
  const instances = new Set<unknown>();
  for (const module of app.get<ModulesContainer>(ModulesContainer).values()) {
    for (const provider of module.providers.values()) {
      const value: unknown = provider.instance;
      if (value && typeof value === 'object' && value.constructor.name === name)
        instances.add(value);
    }
  }
  if (instances.size !== 1)
    throw new Error(`Expected one registered ${name}, found ${instances.size}`);
  return [...instances][0] as T;
}

export function registeredTokenProviders<T>(
  app: NestExpressApplication,
  token: InjectionToken,
): T[] {
  const instances = new Set<unknown>();
  for (const module of app.get<ModulesContainer>(ModulesContainer).values()) {
    const value: unknown = module.providers.get(token)?.instance;
    if (value) instances.add(value);
  }
  if (!instances.size) throw new Error('Registered observation target missing');
  return [...instances] as T[];
}

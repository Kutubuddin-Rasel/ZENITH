const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Brackets } = require('typeorm');
const fs = require('node:fs');
module.exports = async function persistenceCases({
  ds,
  setupDs,
  factory,
  context,
  probe,
  scoped,
  UA,
  UB,
  A,
  B,
  PA,
  PB,
  src,
}) {
  const { Project } = src('projects/entities/project.entity.ts');
  const { Board } = src('boards/entities/board.entity.ts');
  const { BoardColumn } = src('boards/entities/board-column.entity.ts');
  const { UserCapacity } = src(
    'resource-management/entities/user-capacity.entity.ts',
  );
  const { AchievementProgress } = src(
    'gamification/entities/achievement-progress.entity.ts',
  );
  const { Revision } = src('revisions/entities/revision.entity.ts');
  const { PreferenceHistory } = src(
    'user-preferences/entities/preference-history.entity.ts',
  );
  const { Role } = src('rbac/entities/role.entity.ts');
  const { ProjectMember } = src('membership/entities/project-member.entity.ts');
  const { TargetAuthorizationService } = src(
    'core/auth/authorization/target-authorization.service.ts',
  );
  const { PostgresAuthorizationTargetAdapter } = src(
    'database/authorization/postgres-authorization-target.adapter.ts',
  );
  const { PostgresRoleRepository } = src(
    'rbac/repositories/postgres/postgres-role.repository.ts',
  );
  const { RoleHierarchyResolverService } = src(
    'rbac/services/role-hierarchy-resolver.service.ts',
  );
  const { PermissionPolicyService } = src(
    'rbac/services/permission-policy.service.ts',
  );
  const { RedisPermissionCacheStore } = src(
    'rbac/cache/redis-permission-cache.store.ts',
  );
  const { RedisSecurityStore } = src(
    'cache/providers/redis-security-store.provider.ts',
  );
  const { PostgresRequiredAuditAdapter } = src(
    'audit/adapters/postgres-required-audit.adapter.ts',
  );
  const Redis = require('ioredis');
  const authorityRedis = new Redis(process.env.TEST_REDIS_URL, {
    lazyConnect: true,
  });
  await authorityRedis.connect();
  const authority = new TargetAuthorizationService(
    new PostgresAuthorizationTargetAdapter(ds),
    context,
    new PermissionPolicyService(
      new RoleHierarchyResolverService(
        new PostgresRoleRepository(ds.getRepository(Role), factory),
      ),
      new RedisPermissionCacheStore(
        new RedisSecurityStore(authorityRedis),
        undefined,
      ),
    ),
  );
  const canonicalRoles = await setupDs
    .getRepository(Role)
    .find({ where: { isSystemRole: true } });
  const roleId = (name) => {
    const role = canonicalRoles.find((r) => r.legacyEnumValue === name);
    assert(role);
    return role.id;
  };
  for (const [project, user] of [
    [PA, UA],
    [PB, UB],
  ])
    await setupDs
      .getRepository(ProjectMember)
      .update(
        { projectId: project.id, userId: user.id },
        { roleId: roleId('Developer') },
      );
  const asSessionAdmin = async (user, work) => {
    const { User } = src('users/entities/user.entity.ts');
    const before = await setupDs
      .getRepository(User)
      .findOneByOrFail({ id: user.id });
    await setupDs.getRepository(User).update(user.id, { isSuperAdmin: true });
    try {
      return await work();
    } finally {
      await setupDs
        .getRepository(User)
        .update(user.id, { isSuperAdmin: before.isSuperAdmin });
    }
  };
  const repo = (entity) =>
    factory.create(ds.getRepository(entity), 'organizationId');
  const checked = (name, fn, user = UA) =>
    probe(
      name,
      'persistence-closure',
      user,
      fn,
      (value, error) => !error && value === true,
    );
  const rejects = async (fn) => {
    await assert.rejects(
      async () => fn(),
      (error) => error.getStatus?.() === 403,
    );
  };
  const boardA = await setupDs
    .getRepository(Board)
    .save({ projectId: PA.id, name: 'C1 cascade A' });
  const boardB = await setupDs
    .getRepository(Board)
    .save({ projectId: PB.id, name: 'C1 cascade B' });
  const columnA = await setupDs
    .getRepository(BoardColumn)
    .save({ boardId: boardA.id, name: 'C1 column A' });
  const columnB = await setupDs
    .getRepository(BoardColumn)
    .save({ boardId: boardB.id, name: 'C1 column B' });
  let revisionId;
  try {
    await checked(
      'C1P-01 foreign cascade cannot mutate or reparent a child',
      async () => {
        const before = await setupDs
          .getRepository(BoardColumn)
          .findOneByOrFail({ id: columnB.id });
        await rejects(() =>
          repo(Board).save({
            id: boardA.id,
            columns: [{ id: columnB.id, boardId: boardA.id, name: 'forged' }],
          }),
        );
        assert.deepEqual(
          await setupDs
            .getRepository(BoardColumn)
            .findOneByOrFail({ id: columnB.id }),
          before,
        );
        return true;
      },
    );
    await checked(
      'C1P-02 same-tenant cascade update remains available',
      async () => {
        await repo(Board).save({
          id: boardA.id,
          columns: [
            { id: columnA.id, boardId: boardA.id, name: 'C1 updated column A' },
          ],
        });
        assert.equal(
          (await repo(BoardColumn).findOneBy({ id: columnA.id })).name,
          'C1 updated column A',
        );
        return true;
      },
    );
    await checked(
      'C1P-03 contradictory scalar and relation parents reject',
      async () => {
        await rejects(() =>
          repo(Board).save({
            id: boardA.id,
            projectId: PA.id,
            project: { id: PB.id },
          }),
        );
        assert.equal(
          (
            await setupDs
              .getRepository(Board)
              .findOneByOrFail({ id: boardA.id })
          ).projectId,
          PA.id,
        );
        return true;
      },
    );
    await checked(
      'C1P-04 virtual foreign-key ownership supports save read and update',
      async () => {
        const row = await repo(UserCapacity).save({
          user: { id: UA.id },
          date: new Date('2099-01-01'),
          availableHours: 6,
        });
        await repo(UserCapacity).update(row.id, { availableHours: 7 });
        assert.equal(
          Number(
            (await repo(UserCapacity).findOneBy({ id: row.id })).availableHours,
          ),
          7,
        );
        await repo(UserCapacity).delete(row.id);
        return true;
      },
    );
    await checked(
      'C1P-05 virtual foreign-key insert refuses foreign user',
      async () => {
        await rejects(() =>
          repo(UserCapacity).save({
            user: { id: UB.id },
            date: new Date('2099-01-02'),
          }),
        );
        return true;
      },
    );
    await checked(
      'C1P-06 scalar owner without ORM relation remains scoped',
      async () => {
        const row = await repo(AchievementProgress).save({
          userId: UA.id,
          achievementSlug: randomUUID(),
          targetCount: 10,
          currentCount: 2,
        });
        assert.equal(
          (await repo(AchievementProgress).findOneBy({ id: row.id }))
            .currentCount,
          2,
        );
        await scoped(UB, async () => {
          assert.equal(
            await repo(AchievementProgress).findOneBy({ id: row.id }),
            null,
          );
          await rejects(() =>
            repo(AchievementProgress).update(row.id, { currentCount: 8 }),
          );
        });
        await repo(AchievementProgress).delete(row.id);
        return true;
      },
    );
    await checked(
      'C1P-07 multi-entity scoped transaction rolls back all writes',
      async () => {
        const id = randomUUID(),
          before = (await repo(Project).findOneBy({ id: PA.id })).description;
        await assert.rejects(
          () =>
            repo(Project).transaction(async (projects) => {
              await projects.update(PA.id, { description: 'rollback closure' });
              await projects.forEntity(PreferenceHistory).save({
                id,
                userId: UA.id,
                fieldPath: 'synthetic',
                newValue: true,
              });
              throw new Error('controlled rollback');
            }),
          /controlled rollback/,
        );
        assert.equal(
          (await repo(Project).findOneBy({ id: PA.id })).description,
          before,
        );
        assert.equal(
          await setupDs.getRepository(PreferenceHistory).findOneBy({ id }),
          null,
        );
        return true;
      },
    );
    await checked(
      'C1P-08 multi-entity scope rejects foreign parent and raw metadata',
      async () => {
        await repo(Project).transaction(async (projects) => {
          await rejects(() =>
            projects
              .forEntity(PreferenceHistory)
              .save({ userId: UB.id, fieldPath: 'synthetic', newValue: false }),
          );
          assert.throws(
            () => projects.metadata,
            (error) => error.getStatus?.() === 403,
          );
        });
        return true;
      },
    );
    await checked(
      'C1P-09 polymorphic revision follows current persisted target',
      async () => {
        const row = await repo(Revision).save({
          entityType: 'Project',
          entityId: PA.id,
          snapshot: { id: PA.id, name: PA.name },
          action: 'UPDATE',
          changedBy: UA.id,
        });
        revisionId = row.id;
        assert.equal(
          (await repo(Revision).findOneBy({ id: row.id })).entityId,
          PA.id,
        );
        await scoped(UB, async () => {
          assert.equal(await repo(Revision).findOneBy({ id: row.id }), null);
          await rejects(() =>
            repo(Revision).save({
              id: row.id,
              entityType: 'Project',
              entityId: PB.id,
            }),
          );
        });
        return true;
      },
    );
    await checked(
      'C1P-10 unknown revision type never uses snapshot ownership',
      async () => {
        await rejects(() =>
          repo(Revision).save({
            entityType: 'Unknown',
            entityId: PB.id,
            snapshot: { organizationId: A.id },
            action: 'UPDATE',
            changedBy: UA.id,
          }),
        );
        return true;
      },
    );
    await checked(
      'C1P-11 grouped predicates preserve same-tenant positives',
      async () => {
        const result = await repo(Project)
          .createQueryBuilder('project')
          .where(
            new Brackets((qb) =>
              qb
                .where('project.id = :a', { a: PA.id })
                .orWhere('project.id = :b', { b: PB.id }),
            ),
          )
          .getMany();
        assert.deepEqual(
          result.map((row) => row.id),
          [PA.id],
        );
        return true;
      },
    );
    await checked(
      'C1P-12 raw scalar subselect cannot disclose foreign data',
      async () => {
        await rejects(() =>
          Promise.resolve(
            repo(Project)
              .createQueryBuilder('project')
              .addSelect('(SELECT name FROM projects LIMIT 1)', 'leak')
              .getRawMany(),
          ),
        );
        return true;
      },
    );
    await checked(
      'C1P-13 grouped callback cannot inspect raw descriptors',
      async () => {
        await rejects(() =>
          repo(Project)
            .createQueryBuilder('project')
            .where(
              new Brackets((qb) => {
                Object.getOwnPropertyDescriptor(qb, 'connection');
              }),
            )
            .getMany(),
        );
        return true;
      },
    );
    await checked(
      'C1P-14 builder prototype cannot inject connection access',
      async () => {
        await rejects(() =>
          Promise.resolve(
            Object.setPrototypeOf(repo(Project).createQueryBuilder('project'), {
              getMany() {
                return this.connection;
              },
            }),
          ),
        );
        return true;
      },
    );
    await checked(
      'C1P-15 selection maps are available but foreign find scope rejects',
      async () => {
        const value = await repo(Project)
          .createQueryBuilder('project')
          .setFindOptions({
            where: { id: PA.id },
            select: { id: true, organizationId: true },
          })
          .getOne();
        assert.equal(value.organizationId, A.id);
        await rejects(() =>
          Promise.resolve(
            repo(Project)
              .createQueryBuilder('project')
              .setFindOptions({ where: { organizationId: B.id } })
              .getMany(),
          ),
        );
        return true;
      },
    );
    await checked(
      'C1P-16 dynamic mutation SQL callbacks reject before execution',
      async () => {
        const before = (await repo(Project).findOneBy({ id: PA.id }))
          .description;
        await rejects(() =>
          repo(Project).update(PA.id, {
            description: () => '(SELECT name FROM projects LIMIT 1)',
          }),
        );
        assert.equal(
          (await repo(Project).findOneBy({ id: PA.id })).description,
          before,
        );
        return true;
      },
    );
    await checked(
      'C1P-17 shared system role reference remains readable and immutable',
      async () => {
        const role = await setupDs.getRepository(Role).save({
          name: `C1 reference ${randomUUID()}`,
          isSystemRole: true,
          organizationId: null,
        });
        try {
          assert.equal(
            (await repo(Role).findOneBy({ id: role.id })).id,
            role.id,
          );
          await rejects(() => repo(Role).update(role.id, { name: 'forged' }));
          const member = await repo(ProjectMember).findOneBy({
            projectId: PA.id,
            userId: UA.id,
          });
          await repo(ProjectMember).save({
            projectId: member.projectId,
            userId: member.userId,
            roleId: role.id,
          });
          await repo(ProjectMember).save({
            projectId: member.projectId,
            userId: member.userId,
            roleId: null,
          });
        } finally {
          await setupDs.getRepository(Role).delete(role.id);
        }
        return true;
      },
    );
    await checked(
      'C1P-18 target owner lock serializes a competing ownership change',
      async () => {
        const transaction = ds.createQueryRunner(),
          competitor = setupDs.createQueryRunner();
        await transaction.connect();
        await competitor.connect();
        await transaction.startTransaction();
        await competitor.startTransaction();
        let competing;
        try {
          const firstPid = (
              await transaction.query('SELECT pg_backend_pid() pid')
            )[0].pid,
            secondPid = (
              await competitor.query('SELECT pg_backend_pid() pid')
            )[0].pid;
          assert.notEqual(firstPid, secondPid);
          const scopedProject = factory.create(
            transaction.manager.getRepository(Project),
            'organizationId',
          );
          await scopedProject.update(PA.id, {
            description: 'locked current owner',
          });
          competing = competitor.manager
            .getRepository(Project)
            .update(PA.id, { organizationId: B.id });
          let wait;
          for (let attempt = 0; attempt < 100; attempt++) {
            wait = (
              await setupDs.query(
                'SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',
                [secondPid],
              )
            )[0]?.wait_event_type;
            if (wait === 'Lock') break;
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          assert.equal(wait, 'Lock');
          await transaction.commitTransaction();
          await competing;
          await competitor.commitTransaction();
          await rejects(() =>
            repo(Project).update(PA.id, { description: 'after transfer' }),
          );
          assert.equal(
            (
              await setupDs
                .getRepository(Project)
                .findOneByOrFail({ id: PA.id })
            ).description,
            'locked current owner',
          );
        } finally {
          if (transaction.isTransactionActive)
            await transaction.rollbackTransaction();
          if (competitor.isTransactionActive)
            await competitor.rollbackTransaction();
          if (competing) await competing.catch(() => {});
          await transaction.release();
          await competitor.release();
          await setupDs
            .getRepository(Project)
            .update(PA.id, { organizationId: A.id });
        }
        return true;
      },
    );
    await probe(
      'C1P-19 database cascades preserve foreign directly-owned children',
      'persistence-closure',
      UA,
      async () => {
        const { CustomFieldDefinition } = src(
          'custom-fields/entities/custom-field-definition.entity.ts',
        );
        const parent = await setupDs.getRepository(Project).save({
          name: `C1 cascade ${randomUUID()}`,
          key: `C1D${randomUUID().slice(0, 8)}`,
          organizationId: A.id,
        });
        const foreign = await setupDs
          .getRepository(CustomFieldDefinition)
          .save({
            organizationId: B.id,
            projectId: parent.id,
            name: 'foreign malformed legacy child',
            type: 'text',
          });
        const before = await setupDs
          .getRepository(CustomFieldDefinition)
          .findOneByOrFail({ id: foreign.id });
        let error;
        try {
          await repo(Project).delete(parent.id);
        } catch (caught) {
          error = { status: caught.getStatus?.(), message: caught.message };
        }
        const after = await setupDs
          .getRepository(CustomFieldDefinition)
          .findOneBy({ id: foreign.id });
        await setupDs.getRepository(CustomFieldDefinition).delete(foreign.id);
        await setupDs.getRepository(Project).delete(parent.id);
        return { before, after, error };
      },
      (value, error) =>
        !error &&
        value?.error?.status === 403 &&
        JSON.stringify(value.before) === JSON.stringify(value.after),
    );
    await checked(
      'C1P-20 same-tenant database cascade deletion remains available',
      async () => {
        const parent = await setupDs.getRepository(Board).save({
          projectId: PA.id,
          name: `C1 cascade ${randomUUID()}`,
        });
        const child = await setupDs.getRepository(BoardColumn).save({
          boardId: parent.id,
          name: 'same tenant child',
        });
        await repo(Board).delete(parent.id);
        assert.equal(
          await setupDs.getRepository(BoardColumn).findOneBy({ id: child.id }),
          null,
        );
        return true;
      },
    );
    await checked(
      'C1P-21 fresh registration bootstrap commits and rolls back atomically',
      async () => {
        const { User } = src('users/entities/user.entity.ts');
        const { OnboardingProgress } = src(
          'onboarding/entities/onboarding-progress.entity.ts',
        );
        const { PostgresAuthUserRepository } = src(
          'auth/repositories/concrete/postgres-auth-user.repository.ts',
        );
        const identities = new PostgresAuthUserRepository(
          ds.getRepository(User),
        );
        const before = await setupDs
          .getRepository(User)
          .findOneByOrFail({ id: UB.id });
        const email = `c1-fresh-${randomUUID()}@synthetic.invalid`;
        const newUser = await scoped(null, () =>
          identities.provisionRegistration(
            {
              email,
              name: 'Fresh registration',
              passwordHash: 'synthetic-non-login-hash',
            },
            { currentStep: 'welcome', steps: [] },
          ),
        );
        try {
          assert.notEqual(newUser.id, UA.id);
          assert.notEqual(newUser.id, UB.id);
          assert.equal(
            (
              await setupDs
                .getRepository(OnboardingProgress)
                .findOneByOrFail({ userId: newUser.id })
            ).currentStep,
            'welcome',
          );
          const failedEmail = `c1-rollback-${randomUUID()}@synthetic.invalid`;
          await assert.rejects(
            () =>
              scoped(null, () =>
                identities.provisionRegistration(
                  {
                    email: failedEmail,
                    name: 'Must roll back',
                    passwordHash: 'synthetic-non-login-hash',
                  },
                  { currentStep: 'invalid-step', steps: [] },
                ),
              ),
            (error) => error.code === '22P02',
          );
          assert.equal(
            await setupDs.getRepository(User).countBy({ email: failedEmail }),
            0,
          );
          await rejects(() =>
            identities.provisionRegistration(
              { id: UB.id, name: 'forged registration' },
              { currentStep: 'welcome', steps: [] },
            ),
          );
          assert.deepEqual(
            await setupDs.getRepository(User).findOneByOrFail({ id: UB.id }),
            before,
          );
        } finally {
          await setupDs
            .getRepository(OnboardingProgress)
            .delete({ userId: newUser.id });
          await setupDs.getRepository(User).delete(newUser.id);
        }
        return true;
      },
    );
    await checked(
      'C1P-22 document retrieval uses persisted project before provider and SQL',
      async () => {
        const { Document } = src('rag/entities/document.entity.ts');
        const { DocumentSegment } = src(
          'rag/entities/document-segment.entity.ts',
        );
        const { RetrievalService } = src('rag/services/retrieval.service.ts');
        const retrieval = new RetrievalService(authority);
        const segments = [];
        const { Permission } = src('rbac/entities/permission.entity.ts');
        const projectRead = await setupDs
          .getRepository(Permission)
          .findOneBy({ resource: 'projects', action: 'view' });
        assert(projectRead);
        const readerRole = await setupDs
          .getRepository(Role)
          .save({
            name: `C4 document reader ${randomUUID()}`,
            organizationId: A.id,
            permissions: [projectRead],
          });
        const previous = await setupDs
          .getRepository(ProjectMember)
          .findOneByOrFail({ projectId: PA.id, userId: UA.id });
        await setupDs
          .getRepository(ProjectMember)
          .update(
            { projectId: PA.id, userId: UA.id },
            { roleId: readerRole.id },
          );
        const documents = [];
        try {
          for (const project of [PA, PB]) {
            const document = await setupDs.getRepository(Document).save({
              projectId: project.id,
              path: `c1-${randomUUID()}`,
              hash: 'synthetic',
            });
            documents.push(document.id);
            const segment = await setupDs.getRepository(DocumentSegment).save({
              documentId: document.id,
              content: project.id,
              embedding: [1, 0, 0],
              metadata: {},
            });
            segments.push(segment.id);
          }
          await retrieval.validateSources(PA.id, documents[0], [segments[0]]);
          await rejects(() =>
            retrieval.validateSources(PA.id, documents[0], [segments[1]]),
          );
          await assert.rejects(
            () => retrieval.query(PA.id, 'synthetic query'),
            (error) => error.getStatus?.() === 501,
          );
          await rejects(() => retrieval.query(PB.id, 'foreign query'));
          await rejects(() =>
            scoped(null, () => retrieval.query(PA.id, 'missing identity')),
          );
        } finally {
          await setupDs
            .getRepository(DocumentSegment)
            .delete({ documentId: require('typeorm').In(documents) });
          await setupDs.getRepository(Document).delete(documents);
          await setupDs
            .getRepository(ProjectMember)
            .update(
              { projectId: PA.id, userId: UA.id },
              { roleId: previous.roleId },
            );
          await setupDs.getRepository(Role).delete(readerRole.id);
        }
        return true;
      },
    );
    await checked(
      'C1P-23 gamification cache counter and leaderboard retain current owners',
      async () => {
        const Redis = require('ioredis');
        const { UserAchievement } = src(
          'gamification/entities/user-achievement.entity.ts',
        );
        const { Achievement } = src(
          'gamification/entities/achievement.entity.ts',
        );
        const { GamificationService } = src(
          'gamification/gamification.service.ts',
        );
        const redis = new Redis(process.env.TEST_REDIS_URL);
        const keys = [`leaderboard:xp:${A.id}`, `leaderboard:xp:${B.id}`];
        let cacheReads = 0;
        const cache = {
          zscore: async (key, id) => {
            cacheReads++;
            const value = await redis.zscore(key, id);
            return value === null ? null : Number(value);
          },
          zadd: (...args) => redis.zadd(...args.slice(0, 3)),
        };
        const gamification = new GamificationService(
          ds.getRepository(Achievement),
          ds.getRepository(UserAchievement),
          ds.getRepository(AchievementProgress),
          { emit: () => true },
          ds,
          cache,
          factory,
        );
        const slug = `c1-${randomUUID()}`;
        try {
          await redis.zadd(keys[0], 11, UA.id);
          await redis.zadd(keys[1], 999, UA.id);
          assert.equal(await gamification.getUserXp(UA.id), 11);
          const reads = cacheReads;
          await rejects(() => gamification.getUserXp(UB.id));
          assert.equal(cacheReads, reads);
          await Promise.all([
            gamification.incrementProgress(UA.id, slug, 1, 100),
            gamification.incrementProgress(UA.id, slug, 1, 100),
          ]);
          assert.equal(
            (
              await setupDs
                .getRepository(AchievementProgress)
                .findOneByOrFail({ userId: UA.id, achievementSlug: slug })
            ).currentCount,
            2,
          );
          await rejects(() =>
            gamification.incrementProgress(UB.id, slug, 1, 100),
          );
          assert.equal(
            await setupDs
              .getRepository(AchievementProgress)
              .countBy({ userId: UB.id, achievementSlug: slug }),
            0,
          );
          const leaderboard = await gamification.getLeaderboard(100, UA.id);
          assert(leaderboard.entries.every((row) => row.userId !== UB.id));
          await rejects(() => gamification.getLeaderboard(100, UB.id));
        } finally {
          await redis.del(...keys);
          await redis.quit();
          await setupDs
            .getRepository(AchievementProgress)
            .delete({ achievementSlug: slug });
        }
        return true;
      },
    );
    await checked(
      'C1P-24 foreign custom role cannot be assigned through a scalar key',
      async () => {
        const foreign = await setupDs
          .getRepository(Role)
          .save({ name: `C1 foreign ${randomUUID()}`, organizationId: B.id });
        const before = await setupDs
          .getRepository(ProjectMember)
          .findOneByOrFail({ projectId: PA.id, userId: UA.id });
        try {
          await rejects(() =>
            repo(ProjectMember).save({
              projectId: PA.id,
              userId: UA.id,
              roleId: foreign.id,
            }),
          );
          assert.deepEqual(
            await setupDs
              .getRepository(ProjectMember)
              .findOneByOrFail({ projectId: PA.id, userId: UA.id }),
            before,
          );
        } finally {
          await setupDs.getRepository(Role).delete(foreign.id);
        }
        return true;
      },
    );
    await checked(
      'C1P-25 transaction-bound command creates only owned boards and columns',
      async () => {
        const { BoardCommandService } = src(
          'boards/services/board-command.service.ts',
        );
        const { BoardAuthzService } = src(
          'boards/services/board-authz.service.ts',
        );
        const { TypeOrmProjectRepository } = src(
          'database/repositories/typeorm/typeorm-project.repository.ts',
        );
        const { PostgresProjectMemberRepository } = src(
          'membership/repositories/postgres/postgres-project-member.repository.ts',
        );
        const members = new PostgresProjectMemberRepository(
          ds.getRepository(ProjectMember),
          factory,
        );
        const membership = await setupDs
          .getRepository(ProjectMember)
          .findOneByOrFail({ projectId: PA.id, userId: UA.id });
        await setupDs
          .getRepository(ProjectMember)
          .update(
            { projectId: PA.id, userId: UA.id },
            { roleName: 'ProjectLead', roleId: roleId('ProjectLead') },
          );
        const authz = new BoardAuthzService({
          getUserRole: async (projectId, userId) =>
            (await members.findOne(projectId, userId))?.roleName ?? null,
        });
        const commands = new BoardCommandService(
          {},
          new TypeOrmProjectRepository(ds.getRepository(Project), factory),
          authz,
          ds,
          { emit: () => true },
          { invalidateByTags: async () => {} },
          { create: (value) => value },
          factory,
          authority,
        );
        const own = await commands.create(PA.id, UA.id, {
          name: `C1 command ${randomUUID()}`,
          type: 'kanban',
        });
        try {
          assert.equal(own.projectId, PA.id);
          assert.equal(
            await repo(BoardColumn).count({ where: { boardId: own.id } }),
            3,
          );
          await assert.rejects(
            () =>
              commands.create(PB.id, UA.id, {
                name: 'foreign command',
                type: 'kanban',
              }),
            (error) => error.getStatus?.() === 403,
          );
        } finally {
          await setupDs.getRepository(BoardColumn).delete({ boardId: own.id });
          await setupDs.getRepository(Board).delete(own.id);
          await setupDs
            .getRepository(ProjectMember)
            .update(
              { projectId: PA.id, userId: UA.id },
              { roleName: membership.roleName, roleId: membership.roleId },
            );
        }
        return true;
      },
    );
    await checked(
      'C1P-26 administrator classification grants no 2FA population authority',
      async () => {
        const { TwoFactorAdminService } = src(
          'auth/services/strategies/two-factor/two-factor-admin.service.ts',
        );
        const service = new TwoFactorAdminService();
        await assert.rejects(
          () => service.reset(UB.id, UA.id, 'emergency'),
          (error) => error.getStatus?.() === 503,
        );
        await assert.rejects(
          () => service.getStatusFor(UB.id),
          (error) => error.getStatus?.() === 503,
        );
        return true;
      },
    );
    await checked(
      'C1P-27 job tenant IDs and administrator context grant no system authority',
      async () => {
        const { UnrecoverableError } = require('bullmq');
        const constructors = [
          src('projects/processors/project-generation.processor.ts')
            .ProjectGenerationProcessor,
          src('ai/workers/vector-sync.worker.ts').VectorSyncWorker,
          src('integrations/processors/integration-sync.processor.ts')
            .IntegrationSyncProcessor,
          src('scheduled-tasks/purge.processor.ts').ProjectPurgeProcessor,
          src('telemetry/telemetry-flush.processor.ts').TelemetryFlushProcessor,
          src('telemetry/telemetry.processor.ts').TelemetryProcessor,
        ];
        for (const Processor of constructors) {
          const processor = new Processor();
          const job = {
            id: randomUUID(),
            data: {
              organizationId: B.id,
              projectId: PB.id,
              actorId: UA.id,
              bypass: true,
              reason: 'emergency',
            },
          };
          await assert.rejects(
            () => processor.process(job),
            (error) => error instanceof UnrecoverableError,
          );
          await assert.rejects(
            () => scoped(null, () => processor.process(job)),
            (error) => error instanceof UnrecoverableError,
          );
        }
        return true;
      },
    );
    await checked(
      'C1P-28 credential rotation follows current owner and preserves CAS',
      async () => {
        const { User } = src('users/entities/user.entity.ts');
        const { TypeOrmUserRepository } = src(
          'database/repositories/typeorm/typeorm-user.repository.ts',
        );
        const users = new TypeOrmUserRepository(
          ds.getRepository(User),
          factory,
        );
        const before = await setupDs
          .getRepository(User)
          .findOneByOrFail({ id: UA.id });
        const foreign = await setupDs
          .getRepository(User)
          .findOneByOrFail({ id: UB.id });
        try {
          assert.equal(await users.findById(UB.id), null);
          assert.equal(await users.findByEmail(foreign.email), null);
          await rejects(() =>
            users.rotatePassword(
              UB.id,
              foreign.passwordVersion,
              'forged foreign hash',
            ),
          );
          await rejects(() =>
            scoped(null, () =>
              users.rotatePassword(
                UA.id,
                before.passwordVersion,
                'missing identity',
              ),
            ),
          );
          assert(
            await users.rotatePassword(
              UA.id,
              before.passwordVersion,
              'authorized synthetic CAS',
            ),
          );
          assert.equal(
            await users.rotatePassword(
              UA.id,
              before.passwordVersion,
              'stale CAS',
            ),
            false,
          );
          const current = await setupDs
            .getRepository(User)
            .findOneByOrFail({ id: UA.id });
          assert.equal(current.passwordHash, 'authorized synthetic CAS');
          assert.equal(current.passwordVersion, before.passwordVersion + 1);
          assert.deepEqual(
            await setupDs.getRepository(User).findOneByOrFail({ id: UB.id }),
            foreign,
          );
        } finally {
          await setupDs.getRepository(User).update(UA.id, {
            passwordHash: before.passwordHash,
            passwordVersion: before.passwordVersion,
          });
        }
        return true;
      },
    );
    await checked(
      'C1P-29 warm report caches require current persisted project ownership',
      async () => {
        const Redis = require('ioredis');
        const { ReportQueryService } = src(
          'reports/services/report-query.service.ts',
        );
        const { PostgresReportsReadRepository } = src(
          'reports/repositories/postgres/postgres-reports-read.repository.ts',
        );
        const { Issue } = src('issues/entities/issue.entity.ts');
        const { SprintIssue } = src('sprints/entities/sprint-issue.entity.ts');
        const model = new PostgresReportsReadRepository(
          ds.getRepository(Issue),
          ds.getRepository(SprintIssue),
          ds.getRepository(Project),
          factory,
        );
        const redis = new Redis(process.env.TEST_REDIS_URL);
        const { Permission } = src('rbac/entities/permission.entity.ts');
        const permission =
          (await setupDs
            .getRepository(Permission)
            .findOneBy({ resource: 'reports', action: 'view' })) ||
          (await setupDs.getRepository(Permission).save({
            resource: 'reports',
            action: 'view',
            description: 'Synthetic explicit C3 report grant',
          }));
        const extraPermissions = [];
        for (const resource of ['issues', 'sprints']) {
          const granted = await setupDs
            .getRepository(Permission)
            .findOneBy({ resource, action: 'view' });
          assert(granted);
          extraPermissions.push(granted);
        }
        const explicitRole = await setupDs.getRepository(Role).save({
          name: `C3 report ${randomUUID()}`,
          organizationId: A.id,
          permissions: [permission, ...extraPermissions],
        });
        const previousMember = await setupDs
          .getRepository(ProjectMember)
          .findOneByOrFail({ projectId: PA.id, userId: UA.id });
        await setupDs
          .getRepository(ProjectMember)
          .update(
            { projectId: PA.id, userId: UA.id },
            { roleId: explicitRole.id },
          );
        const prefix = `c1-report-probe:${randomUUID()}:`;
        const keys = [];
        let cacheReads = 0;
        const cache = {
          get: async (key) => {
            cacheReads++;
            const value = await redis.get(prefix + key);
            return value === null ? undefined : JSON.parse(value);
          },
          set: async (key, value) => {
            keys.push(prefix + key);
            await redis.set(prefix + key, JSON.stringify(value), 'EX', 60);
          },
        };
        const { Sprint, SprintStatus } = src(
          'sprints/entities/sprint.entity.ts',
        );
        const { SprintSnapshot } = src(
          'sprints/entities/sprint-snapshot.entity.ts',
        );
        const { SprintQueryService } = src(
          'sprints/services/sprint-query.service.ts',
        );
        const { PostgresSprintRepository } = src(
          'sprints/repositories/postgres/postgres-sprint.repository.ts',
        );
        const { PostgresSprintSnapshotRepository } = src(
          'sprints/repositories/postgres/postgres-sprint-snapshot.repository.ts',
        );
        const { PostgresProjectLookupAdapter } = src(
          'sprints/adapters/postgres-project-lookup.adapter.ts',
        );
        const { ProjectMemberQueryService } = src(
          'membership/services/project-member-query.service.ts',
        );
        const { PostgresProjectMemberRepository } = src(
          'membership/repositories/postgres/postgres-project-member.repository.ts',
        );
        const projectLookup = new PostgresProjectLookupAdapter(
          ds.getRepository(Project),
          factory,
        );
        projectLookup.onModuleInit();
        const sprints = new SprintQueryService(
          new PostgresSprintRepository(
            ds.getRepository(Sprint),
            ds.getRepository(SprintIssue),
            factory,
          ),
          new PostgresSprintSnapshotRepository(
            ds.getRepository(SprintSnapshot),
            factory,
          ),
          projectLookup,
          new ProjectMemberQueryService(
            new PostgresProjectMemberRepository(
              ds.getRepository(ProjectMember),
              factory,
            ),
            authority,
          ),
          authority,
        );
        const completed = await setupDs.getRepository(Sprint).save({
          projectId: PA.id,
          name: 'C4 native completed sprint',
          status: SprintStatus.COMPLETED,
          startDate: new Date('2026-10-01'),
          endDate: new Date('2026-10-10'),
        });
        const service = new ReportQueryService(
          sprints,
          model,
          cache,
          context,
          authority,
        );
        const routes = [
          ['getVelocity', 'velocity', ''],
          ['getCumulativeFlow', 'cfd', ':30'],
          ['getEpicProgress', 'epic-progress', ''],
          ['getIssueBreakdown', 'breakdown', ''],
        ];
        try {
          const actual = await service.getIssueBreakdown({
            projectId: PA.id,
            userId: UA.id,
          });
          assert.equal(actual.totalIssues, 1);
          for (const [method, segment, suffix] of routes) {
            const expected = await service[method]({
              projectId: PA.id,
              userId: UA.id,
            });
            if (segment === 'velocity')
              assert(expected.some((row) => row.sprintId === completed.id));
            await cache.set(`reports:${segment}:${A.id}:${PA.id}${suffix}`, {
              marker: 'stale private aggregate',
              totalIssues: 999,
            });
            await cache.set(`reports:${segment}:${B.id}:${PB.id}${suffix}`, {
              marker: 'foreign cached report',
            });
            await cache.set(`reports:${segment}:${PB.id}${suffix}`, {
              marker: 'legacy foreign cached report',
            });
            assert.deepEqual(
              await service[method]({ projectId: PA.id, userId: UA.id }),
              expected,
            );
            const before = cacheReads;
            await rejects(() =>
              service[method]({ projectId: PB.id, userId: UA.id }),
            );
            await rejects(() =>
              service[method]({
                projectId: PB.id,
                userId: UA.id,
                organizationId: B.id,
              }),
            );
            await rejects(() =>
              scoped(null, () =>
                service[method]({
                  projectId: PA.id,
                  userId: UA.id,
                  organizationId: A.id,
                }),
              ),
            );
            assert.equal(cacheReads, before);
          }
          await setupDs
            .getRepository(Project)
            .update(PA.id, { organizationId: B.id });
          const before = cacheReads;
          await rejects(() =>
            service.getIssueBreakdown({ projectId: PA.id, userId: UA.id }),
          );
          assert.equal(cacheReads, before);
        } finally {
          await setupDs
            .getRepository(Project)
            .update(PA.id, { organizationId: A.id });
          if (keys.length) await redis.del(...keys);
          await redis.quit();
          await setupDs
            .getRepository(ProjectMember)
            .update(
              { projectId: PA.id, userId: UA.id },
              { roleId: previousMember.roleId },
            );
          await setupDs.getRepository(Role).delete(explicitRole.id);
          await setupDs.getRepository(Sprint).delete(completed.id);
        }
        return true;
      },
    );
    const { Session, SessionStatus } = src(
      'session/entities/session.entity.ts',
    );
    const { User } = src('users/entities/user.entity.ts');
    const { PostgresSessionStoreRepository } = src(
      'session/repositories/postgres/postgres-session-store.repository.ts',
    );
    const { PostgresSessionUserLookupRepository } = src(
      'session/repositories/postgres/postgres-session-user-lookup.repository.ts',
    );
    const rawSessions = setupDs.getRepository(Session);
    const store = new PostgresSessionStoreRepository(
      ds.getRepository(Session),
      factory,
      ds,
      authority,
      new PostgresRequiredAuditAdapter(ds, context, factory),
    );
    const users = new PostgresSessionUserLookupRepository(
      ds.getRepository(User),
      factory,
    );
    const sessions = await rawSessions.save([
      {
        sessionId: randomUUID(),
        userId: UA.id,
        lastActivity: new Date(),
        expiresAt: new Date(0),
      },
      {
        sessionId: randomUUID(),
        userId: UA.id,
        lastActivity: new Date(),
        expiresAt: new Date(Date.now() + 600000),
      },
      {
        sessionId: randomUUID(),
        userId: UB.id,
        lastActivity: new Date(),
        expiresAt: new Date(0),
        isSuspicious: true,
        isLocked: true,
      },
      {
        sessionId: randomUUID(),
        userId: UB.id,
        lastActivity: new Date(),
        expiresAt: new Date(Date.now() + 600000),
      },
    ]);
    const own = sessions.slice(0, 2),
      foreign = sessions.slice(2);
    const ids = (rows) => rows.map((row) => row.id).sort();
    const before = await rawSessions.findBy({ userId: UB.id });
    let created;
    try {
      await checked(
        'C1P-30 enterprise session reads and counts follow current tenant',
        async () => {
          assert.equal(await users.userExists(UA.id), true);
          assert.equal(await users.userExists(UB.id), false);
          assert.equal(await store.findById(foreign[0].sessionId), null);
          assert.equal(await store.findActiveById(foreign[0].sessionId), null);
          const current = await store.findActiveById(own[0].sessionId);
          assert.equal(current.id, own[0].id);
          assert.equal(current.user.organizationId, A.id);
          await rejects(() => store.findAllActive());
          assert.deepEqual(
            ids(await asSessionAdmin(UA, () => store.findAllActive())),
            ids(own),
          );
          assert.deepEqual(ids(await store.findActiveByUser(UA.id)), ids(own));
          assert.deepEqual(
            ids(await store.findActiveByUser(UA.id, own[0].sessionId)),
            [own[1].id],
          );
          await rejects(() => store.findActiveByUser(UB.id));
          await rejects(() => store.findRecentActiveByUser(UB.id, new Date(0)));
          assert.deepEqual(
            ids(await store.findRecentActiveByUser(UA.id, new Date(0))),
            ids(own),
          );
          assert.deepEqual(
            ids(
              await asSessionAdmin(UA, () =>
                store.findExpiredActive(new Date()),
              ),
            ),
            [own[0].id],
          );
          assert.equal(
            await asSessionAdmin(UA, () =>
              store.countByStatus(SessionStatus.ACTIVE),
            ),
            2,
          );
          await rejects(() => store.countActiveByUser(UB.id));
          assert.equal(await store.countActiveByUser(UA.id), 2);
          assert.equal(
            await asSessionAdmin(UA, () => store.countSuspicious()),
            0,
          );
          assert.equal(await asSessionAdmin(UA, () => store.countLocked()), 0);
          await rejects(() =>
            scoped(null, () => store.findById(own[0].sessionId)),
          );
          await rejects(() => scoped(null, () => store.findAllActive()));
          await rejects(() =>
            scoped(null, () => store.countByStatus(SessionStatus.ACTIVE)),
          );
          await rejects(() => scoped(null, () => users.userExists(UA.id)));
          return true;
        },
      );
      await checked(
        'C1P-31 enterprise session inserts and bulk mutations reject foreign owners',
        async () => {
          const newSession = {
            sessionId: randomUUID(),
            userId: UA.id,
            lastActivity: new Date(),
            expiresAt: new Date(Date.now() + 600000),
          };
          await rejects(() => store.persist({ ...newSession, userId: UB.id }));
          await rejects(() => scoped(null, () => store.persist(newSession)));
          created = await store.persist(newSession);
          assert.equal(created.userId, UA.id);
          await store.updateActiveByUser(UA.id, { requestCount: 7 });
          assert(
            (await store.findActiveByUser(UA.id)).every(
              (row) => row.requestCount === 7,
            ),
          );
          await store.updateBySessionId(own[1].sessionId, { isLocked: true });
          assert.equal((await store.findById(own[1].sessionId)).isLocked, true);
          await rejects(() =>
            store.updateBySessionId(foreign[0].sessionId, { isLocked: false }),
          );
          await rejects(() =>
            store.updateActiveByUser(UB.id, {
              status: SessionStatus.TERMINATED,
            }),
          );
          await rejects(() =>
            store.persist({ id: foreign[0].id, userId: UA.id }),
          );
          await rejects(() =>
            store.updateBySessionId(own[0].sessionId, { userId: UB.id }),
          );
          await rejects(() =>
            scoped(null, () =>
              store.updateBySessionId(own[0].sessionId, { requestCount: 8 }),
            ),
          );
          await rejects(() =>
            scoped(null, () =>
              store.updateActiveByUser(UA.id, { requestCount: 8 }),
            ),
          );
          assert.deepEqual(await rawSessions.findBy({ userId: UB.id }), before);
          return true;
        },
      );
      await checked(
        'C1P-32 enterprise session ownership follows the persisted user',
        async () => {
          await setupDs
            .getRepository(User)
            .update(UA.id, { organizationId: B.id });
          try {
            await rejects(() => store.findById(own[0].sessionId));
            assert.equal(await users.userExists(UA.id), false);
            await rejects(() =>
              store.updateBySessionId(own[0].sessionId, { requestCount: 9 }),
            );
            await scoped(UB, async () => {
              await rejects(() => store.findById(own[0].sessionId));
              await asSessionAdmin(UB, async () => {
                assert.equal(
                  (await store.findById(own[0].sessionId)).id,
                  own[0].id,
                );
                assert.equal(await users.userExists(UA.id), true);
                await store.updateBySessionId(own[0].sessionId, {
                  requestCount: 10,
                });
              });
            });
            assert.equal(
              (await rawSessions.findOneByOrFail({ id: own[0].id }))
                .requestCount,
              10,
            );
            assert.deepEqual(
              await rawSessions.findBy({ userId: UB.id }),
              before,
            );
          } finally {
            await setupDs
              .getRepository(User)
              .update(UA.id, { organizationId: A.id });
          }
          return true;
        },
      );
      fs.writeFileSync(
        process.env.ZENITH_EVIDENCE_DIR + '/SESSION_FIX_STATES.json',
        JSON.stringify(
          {
            before,
            after: await rawSessions.findBy({ userId: UB.id }),
            ownAfter: await rawSessions.findBy({ userId: UA.id }),
          },
          null,
          2,
        ),
      );
    } finally {
      await rawSessions.delete([
        ...sessions.map((row) => row.id),
        ...(created ? [created.id] : []),
      ]);
    }
  } finally {
    await authorityRedis.quit();
    if (revisionId) await setupDs.getRepository(Revision).delete(revisionId);
    await setupDs.getRepository(Board).delete([boardA.id, boardB.id]);
  }
};

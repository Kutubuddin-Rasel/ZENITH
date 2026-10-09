const fs = require('fs'),
  assert = require('assert'),
  { AsyncLocalStorage } = require('async_hooks'),
  { randomUUID } = require('crypto');
const DEP = process.cwd() + '/node_modules/';
require(DEP + 'reflect-metadata');
require(DEP + 'ts-node').register({
  transpileOnly: true,
  project: process.cwd() + '/tsconfig.json',
});
require(DEP + 'tsconfig-paths/register');
const src = (p) => require(process.cwd() + '/src/' + p),
  { DataSource } = require(DEP + 'typeorm'),
  { ConfigService } = require(DEP + '@nestjs/config'),
  { ClsService } = require(DEP + 'nestjs-cls');
const E = process.env.ZENITH_EVIDENCE_DIR;
assert(E);
fs.mkdirSync(E, { recursive: true });
const records = [],
  queries = [];
const logger = {
  logQuery: (sql, parameters) => queries.push({ sql, parameters }),
  logQueryError: (error, sql, parameters) =>
    queries.push({ error: String(error), sql, parameters }),
  logQuerySlow() {},
  logSchemaBuild() {},
  logMigration() {},
  log() {},
};
const { createDatabaseConfig } = src('database/config/database.config.ts');
const config = createDatabaseConfig(new ConfigService());
const cls = new ClsService(new AsyncLocalStorage()),
  { TenantContext } = src('core/tenant/tenant-context.service.ts'),
  context = new TenantContext(cls);
const { TenantDataSource } = src('database/tenant-data-source.ts');
const ds = new TenantDataSource(
  {
    ...config,
    replication: undefined,
    synchronize: false,
    migrationsRun: false,
    dropSchema: false,
    logging: ['query', 'error'],
    logger,
  },
  context,
);
const fixtureUrl = new URL(process.env.ZENITH_TEST_FIXTURE_DATABASE_URL);
assert.equal(fixtureUrl.username, 'zenith_fixture');
assert.equal(fixtureUrl.hostname, '127.0.0.1');
assert.equal(fixtureUrl.pathname, '/zenith_test_a3');
const setupDs = new DataSource({
  ...config,
  username: 'zenith_fixture',
  password: decodeURIComponent(fixtureUrl.password),
  replication: undefined,
  synchronize: false,
  migrationsRun: false,
  dropSchema: false,
});
const { TenantRepositoryFactory } = src(
  'core/tenant/tenant-repository.factory.ts',
);
const { TenantQueryFilter } = src(
    'core/tenant/repository/tenant-query.filter.ts',
  ),
  { TenantWriteGuard } = src('core/tenant/repository/tenant-write.guard.ts'),
  { TenantRlsSessionManager } = src(
    'core/tenant/repository/tenant-rls-session.manager.ts',
  ),
  { UnsafeManagerGate } = src('core/tenant/repository/unsafe-manager.gate.ts');
const factory = new TenantRepositoryFactory(
  new TenantQueryFilter(context),
  new TenantWriteGuard(context),
  new TenantRlsSessionManager(context),
  new UnsafeManagerGate(),
);
const { JwtTenantIdentityResolver } = src(
    'core/tenant/adapters/jwt-tenant-identity.resolver.ts',
  ),
  resolver = new JwtTenantIdentityResolver();
const { Project } = src('projects/entities/project.entity.ts'),
  { Issue } = src('issues/entities/issue.entity.ts'),
  { Comment } = src('comments/entities/comment.entity.ts'),
  { Attachment } = src('attachments/entities/attachment.entity.ts'),
  { User } = src('users/entities/user.entity.ts'),
  { Organization } = src('organizations/entities/organization.entity.ts'),
  { ProjectMember } = src('membership/entities/project-member.entity.ts');
const { TypeOrmProjectRepository } = src(
    'database/repositories/typeorm/typeorm-project.repository.ts',
  ),
  { TypeormCommentRepository } = src(
    'comments/repositories/postgres/typeorm-comment.repository.ts',
  ),
  { TypeormAttachmentRepository } = src(
    'attachments/repositories/typeorm-attachment.repository.ts',
  ),
  { AttachmentHistory } = src(
    'attachments/entities/attachment-history.entity.ts',
  );
const { PostgresAnalyticsReadRepository } = src(
    'analytics/repositories/postgres/postgres-analytics-read.repository.ts',
  ),
  { PostgresReportsReadRepository } = src(
    'reports/repositories/postgres/postgres-reports-read.repository.ts',
  ),
  { SprintIssue } = src('sprints/entities/sprint-issue.entity.ts');
const { AuditService } = src('audit/services/audit.service.ts'),
  { AuditLog, AuditEventType } = src('audit/entities/audit-log.entity.ts');
let A,
  B,
  UA,
  UB,
  CA,
  PA,
  PB,
  IA,
  IB,
  CB,
  AB,
  wrap,
  raw,
  common,
  comments,
  attachments,
  analytics,
  reports;
function scoped(user, fn) {
  return cls.runWith({}, async () => {
    if (user) {
      const identity = resolver.resolve({ user });
      context.setTenantId(identity.tenantId);
      cls.set('actorId', user.id);
    }
    return fn();
  });
}
async function probe(name, category, user, fn, judge) {
  const start = queries.length;
  let observed, error;
  try {
    observed = await scoped(user, fn);
  } catch (e) {
    error = {
      name: e.constructor.name,
      message: e.message,
      code: e.code,
      status: e.getStatus?.(),
    };
  }
  const secure = judge(observed, error);
  assert.equal(typeof secure, 'boolean');
  const row = {
    name,
    category,
    actor: user
      ? {
          id: user.id,
          tenant: user.organizationId,
          isSuperAdmin: user.isSuperAdmin,
        }
      : null,
    expected:
      'deny foreign/missing/unsafe scope; retain legitimate same-tenant behavior',
    securityResult: secure ? 'PASS' : 'FAIL',
    observed,
    error,
    queries: queries.slice(start),
  };
  records.push(row);
  fs.writeFileSync(
    E + '/CHARACTERIZATION.json',
    JSON.stringify(
      {
        sourceHead:
          process.env.ZENITH_CANDIDATE_SHA ||
          'uncommitted snapshot; see source manifest',
        records,
      },
      null,
      2,
    ),
  );
  console.log(
    name + ': ' + row.securityResult + (error ? ' (' + error.code + ')' : ''),
  );
}
const denied = (o, e) =>
  !!e &&
  (e.status === 403 || /TenantContext is empty|tenant scope/i.test(e.message));
const noForeign = (o, e) =>
  denied(o, e) ||
  (!e &&
    Array.isArray(o) &&
    !o.some(
      (x) =>
        x.id === PB.id || x.id === IB.id || x.id === CB.id || x.id === AB.id,
    ));
async function state(manager = setupDs.manager) {
  return {
    project: await manager.getRepository(Project).findOneBy({ id: PB.id }),
    comment: await manager.getRepository(Comment).findOneBy({ id: CB.id }),
    issue: await manager.getRepository(Issue).findOneBy({ id: IB.id }),
    attachment: await manager
      .getRepository(Attachment)
      .findOneBy({ id: AB.id }),
  };
}
async function mutation(fn) {
  const before = await state();
  let result, error, inside;
  const sentinel = new Error('fixture rollback');
  try {
    await ds.transaction(async (m) => {
      await m.query('SAVEPOINT mutation_probe');
      try {
        result = await fn(m);
      } catch (e) {
        await m.query('ROLLBACK TO SAVEPOINT mutation_probe');
        error = {
          name: e.constructor.name,
          message: e.message,
          status: e.getStatus?.(),
          code: e.code,
        };
      }
      inside = await state(m);
      assert(
        Object.values(inside).every((value) => value === null),
        'RLS must hide foreign rows inside the runtime mutation transaction',
      );
      throw sentinel;
    });
  } catch (e) {
    assert.equal(e, sentinel);
  }
  const after = await state();
  assert.deepEqual(after, before);
  return {
    result,
    error,
    before,
    inside,
    after,
    fixtureRollbackPreserved: true,
    changedForeign: JSON.stringify(before) !== JSON.stringify(after),
    foreignHiddenInsideRuntimeTransaction: Object.values(inside).every(
      (value) => value === null,
    ),
  };
}
const mutationDenied = (o) =>
  !!o && !!o.error && o.error.status === 403 && !o.changedForeign;
const barrier = (n) => {
  let count = 0,
    release;
  const promise = new Promise((r) => (release = r));
  return async () => {
    if (++count === n) release();
    await promise;
  };
};
(async () => {
  await ds.initialize();
  await setupDs.initialize();
  try {
    const identity = (
      await ds.query(
        'SELECT current_user,session_user,current_database(),r.rolsuper,r.rolbypassrls,r.rolcreaterole,r.rolcreatedb,r.rolinherit FROM pg_roles r WHERE rolname=current_user',
      )
    )[0];
    assert.equal(identity.current_user, 'zenith_c2_app');
    assert(
      !identity.rolsuper &&
        !identity.rolbypassrls &&
        !identity.rolcreaterole &&
        !identity.rolcreatedb,
    );
    const owners = await ds.query(
      "SELECT tablename,tableowner FROM pg_tables WHERE schemaname='public'",
    );
    assert(
      owners.length >= 83 &&
        owners.every((x) => x.tableowner !== 'zenith_c2_app'),
    );
    const membership = await ds.query(
      'SELECT * FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname=current_user)',
    );
    assert.equal(membership.length, 0);
    fs.writeFileSync(
      E + '/APP_ROLE_PROOF.json',
      JSON.stringify(
        {
          identity,
          owners,
          membership,
          version: await ds.query('select version()'),
          extensions: await ds.query(
            'select extname,extversion from pg_extension',
          ),
          schemaMutation: {
            synchronize: ds.options.synchronize,
            migrationsRun: ds.options.migrationsRun,
            dropSchema: ds.options.dropSchema,
          },
          policies: await ds.query('select * from pg_policies'),
        },
        null,
        2,
      ),
    );
    const tag = randomUUID().slice(0, 8);
    A = await setupDs
      .getRepository(Organization)
      .save({ name: 'C1 synthetic A' });
    B = await setupDs
      .getRepository(Organization)
      .save({ name: 'C1 synthetic B' });
    UA = await setupDs.getRepository(User).save({
      name: 'A ordinary developer',
      email: 'c1-a-' + tag + '@example.invalid',
      passwordHash: 'synthetic-disabled-login',
      organizationId: A.id,
      isSuperAdmin: false,
    });
    UB = await setupDs.getRepository(User).save({
      name: 'B ordinary viewer',
      email: 'c1-b-' + tag + '@example.invalid',
      passwordHash: 'synthetic-disabled-login',
      organizationId: B.id,
      isSuperAdmin: false,
    });
    CA = await setupDs.getRepository(User).save({
      name: 'A collaborator',
      email: 'c1-c-' + tag + '@example.invalid',
      passwordHash: 'synthetic-disabled-login',
      organizationId: A.id,
      isSuperAdmin: false,
    });
    raw = setupDs.getRepository(Project);
    PA = await setupDs.getRepository(Project).save({
      name: 'C1 project A ' + tag,
      key: 'C1A' + tag,
      organizationId: A.id,
    });
    PB = await setupDs.getRepository(Project).save({
      name: 'C1 project B ' + tag,
      key: 'C1B' + tag,
      organizationId: B.id,
    });
    await setupDs.getRepository(ProjectMember).save([
      { projectId: PA.id, userId: UA.id, roleName: 'Developer' },
      { projectId: PA.id, userId: CA.id, roleName: 'Viewer' },
      { projectId: PB.id, userId: UB.id, roleName: 'Developer' },
    ]);
    assert.equal(
      await setupDs
        .getRepository(ProjectMember)
        .countBy({ projectId: PB.id, userId: UA.id }),
      0,
    );
    IA = await setupDs.getRepository(Issue).save({
      projectId: PA.id,
      title: 'C1 issue A',
      status: 'Done',
      storyPoints: 2,
      reporterId: UA.id,
    });
    IB = await setupDs.getRepository(Issue).save({
      projectId: PB.id,
      title: 'C1 issue B',
      status: 'Done',
      storyPoints: 5,
      reporterId: UB.id,
    });
    await setupDs
      .getRepository(Comment)
      .save({ issueId: IA.id, authorId: UA.id, content: 'A own comment' });
    CB = await setupDs
      .getRepository(Comment)
      .save({ issueId: IB.id, authorId: UB.id, content: 'B foreign comment' });
    AB = await setupDs.getRepository(Attachment).save({
      issueId: IB.id,
      uploaderId: UB.id,
      filename: 'c1-b.txt',
      filepath: 'synthetic/c1-b.txt',
    });
    await setupDs.getRepository(AuditLog).save([
      {
        organizationId: A.id,
        eventType: AuditEventType.DATA_EXPORT,
        userId: UA.id,
        projectId: PA.id,
        description: 'synthetic A audit',
      },
      {
        organizationId: B.id,
        eventType: AuditEventType.DATA_EXPORT,
        userId: UB.id,
        projectId: PB.id,
        description: 'synthetic B audit',
      },
    ]);
    wrap = factory.create(raw, 'organizationId');
    common = new TypeOrmProjectRepository(raw, factory);
    comments = new TypeormCommentRepository(ds.getRepository(Comment), factory);
    attachments = new TypeormAttachmentRepository(
      ds.getRepository(Attachment),
      ds.getRepository(AttachmentHistory),
      factory,
    );
    analytics = new PostgresAnalyticsReadRepository(ds, context);
    reports = new PostgresReportsReadRepository(
      ds.getRepository(Issue),
      ds.getRepository(SprintIssue),
      raw,
      factory,
    );
    fs.writeFileSync(
      E + '/SYNTHETIC_IDENTITIES.json',
      JSON.stringify(
        {
          A,
          B,
          UA: {
            id: UA.id,
            organizationId: UA.organizationId,
            isSuperAdmin: false,
          },
          UB: {
            id: UB.id,
            organizationId: UB.organizationId,
            isSuperAdmin: false,
          },
          collaborator: { id: CA.id, organizationId: CA.organizationId },
          PA,
          PB,
          IA,
          IB,
          CB,
          AB,
          members: await ds.getRepository(ProjectMember).find(),
          scopeBinding:
            'actual JwtTenantIdentityResolver + TenantContext + nestjs-cls; repository-level tests, no HTTP login/auth certification',
        },
        null,
        2,
      ),
    );
    await probe(
      'R01 missing context wrapper',
      'read',
      null,
      () => wrap.find(),
      (o, e) => denied(o, e),
    );
    await probe(
      'R02 explicit foreign filter overwritten',
      'read',
      UA,
      () => wrap.find({ where: { organizationId: B.id } }),
      (o, e) => denied(o, e),
    );
    await probe(
      'R03 foreign project ID common adapter',
      'read',
      UA,
      () => common.findById(PB.id),
      (o, e) => denied(o, e) || (!e && o === null),
    );
    await probe(
      'R04 where replaces wrapper predicate',
      'read',
      UA,
      () =>
        wrap
          .createQueryBuilder('p')
          .where('p.id = :id', { id: PB.id })
          .getMany(),
      noForeign,
    );
    await probe(
      'R05 orWhere escapes wrapper predicate',
      'read',
      UA,
      () =>
        wrap
          .createQueryBuilder('p')
          .orWhere('p.id = :foreign', { foreign: PB.id })
          .getMany(),
      noForeign,
    );
    await probe(
      'R06 foreign joined comments',
      'read',
      UA,
      () =>
        wrap
          .createQueryBuilder('p')
          .innerJoin(Issue, 'i', 'i.projectId = p.id')
          .innerJoin(Comment, 'c', 'c.issueId = i.id')
          .where('c.id = :id', { id: CB.id })
          .select(['p.id', 'c.id'])
          .getRawMany(),
      (o, e) => !e && !o.some((x) => x.c_id === CB.id),
    );
    await probe(
      'R07 count replacement',
      'read',
      UA,
      () =>
        wrap
          .createQueryBuilder('p')
          .where('p.id = :id', { id: PB.id })
          .getCount(),
      (o, e) => !e && o === 0,
    );
    await probe(
      'R08 pagination common adapter',
      'read',
      UA,
      () => common.findAndCount({ order: { key: 'ASC' }, take: 10, skip: 0 }),
      (o, e) => !e && !o[0].some((x) => x.id === PB.id),
    );
    await probe(
      'R09 indirect comment keyset',
      'read',
      UA,
      () => comments.listKeyset(IB.id, 10),
      noForeign,
    );
    await probe(
      'R10 raw builder parameter replacement clone',
      'read',
      UA,
      () =>
        wrap
          .createQueryBuilder('p')
          .clone()
          .setParameter('tenantId', B.id)
          .getMany(),
      noForeign,
    );
    await probe(
      'R11 unsafe manager raw SQL',
      'read',
      UA,
      () =>
        wrap
          .getUnsafeManager('C1 synthetic characterization')
          .query('SELECT id,"organizationId" FROM projects WHERE id=$1', [
            PB.id,
          ]),
      noForeign,
    );
    await probe(
      'R12 same-tenant wrapper and collaborator positive',
      'positive',
      CA,
      () => wrap.find(),
      (o, e) => !e && o.length === 1 && o[0].id === PA.id,
    );
    await probe(
      'R13 safe composed andWhere foreign denied',
      'read',
      UA,
      () =>
        wrap
          .createQueryBuilder('p')
          .andWhere('p.id = :id', { id: PB.id })
          .getMany(),
      noForeign,
    );
    await probe(
      'R14 common foreign organization argument',
      'read',
      UA,
      () => common.findByOrganization(B.id),
      noForeign,
    );
    await probe(
      'R15 analytics raw SQL foreign denied',
      'read',
      UA,
      () => analytics.findDoneIssuesForCycleTime(PB.id, 30),
      noForeign,
    );
    await probe(
      'R16 analytics missing context denies',
      'read',
      null,
      () => analytics.findDoneIssuesForCycleTime(PB.id, 30),
      denied,
    );
    await probe(
      'R17 analytics same tenant positive',
      'positive',
      UA,
      () => analytics.findDoneIssuesForCycleTime(PA.id, 30),
      (o, e) => !e && o.length === 1 && o[0].id === IA.id,
    );
    await probe(
      'R18 reports indirect ownership invalid column',
      'availability',
      UA,
      () => reports.getIssueBreakdown(A.id, PA.id),
      (o, e) => !e && o.totalIssues === 1,
    );
    await probe(
      'R19 indirect attachment read foreign',
      'read',
      UA,
      () => attachments.findByTarget('issueId', IB.id),
      noForeign,
    );
    await probe(
      'R20 current system global project scheduling',
      'system',
      null,
      () => reports.findActiveProjectsForScheduling(),
      noForeign,
    );
    await probe(
      'R21 audit stats where replaces tenant',
      'read',
      UA,
      async () => {
        const audit = new AuditService(
          ds.getRepository(AuditLog),
          ds.getRepository(User),
          undefined,
          new TenantQueryFilter(context),
        );
        return audit.getAuditStats(A.id);
      },
      (o, e) =>
        !e &&
        !o.topUsers.some((x) => x.userId === UB.id) &&
        !o.topProjects.some((x) => x.projectId === PB.id),
    );
    await probe(
      'W01 insert indirect foreign parent',
      'write',
      UA,
      () =>
        mutation(async (m) => {
          const repo = new TypeormCommentRepository(
            m.getRepository(Comment),
            factory,
          );
          return repo.save(
            repo.create({
              issueId: IB.id,
              authorId: UA.id,
              content: 'foreign inserted',
            }),
          );
        }),
      mutationDenied,
    );
    await probe(
      'W02 partial foreign ID save wrapper',
      'write',
      UA,
      () =>
        mutation((m) =>
          factory
            .create(m.getRepository(Project), 'organizationId')
            .save({ id: PB.id, description: 'foreign overwrite' }),
        ),
      mutationDenied,
    );
    await probe(
      'W03 foreign ID delete common adapter',
      'write',
      UA,
      () =>
        mutation(async (m) => {
          const r = new TypeOrmProjectRepository(
            m.getRepository(Project),
            factory,
          );
          return r.remove({ ...PB });
        }),
      mutationDenied,
    );
    await probe(
      'W04 bulk update raw wrapper builder',
      'write',
      UA,
      () =>
        mutation((m) =>
          factory
            .create(m.getRepository(Project), 'organizationId')
            .createQueryBuilder('p')
            .update()
            .set({ description: 'bulk foreign' })
            .where('id IN (:...ids)', { ids: [PA.id, PB.id] })
            .execute(),
        ),
      mutationDenied,
    );
    await probe(
      'W05 bulk delete raw wrapper builder',
      'write',
      UA,
      () =>
        mutation((m) =>
          factory
            .create(m.getRepository(Project), 'organizationId')
            .createQueryBuilder('p')
            .delete()
            .where('id IN (:...ids)', { ids: [PA.id, PB.id] })
            .execute(),
        ),
      mutationDenied,
    );
    await probe(
      'W06 missing context foreign save',
      'write',
      null,
      () =>
        mutation((m) =>
          factory.create(m.getRepository(Project), 'organizationId').save({
            id: PB.id,
            organizationId: B.id,
            description: 'missing context',
          }),
        ),
      mutationDenied,
    );
    await probe(
      'W07 indirect existing comment mutation',
      'write',
      UA,
      () =>
        mutation((m) =>
          new TypeormCommentRepository(m.getRepository(Comment), factory).save({
            ...CB,
            content: 'foreign overwrite',
          }),
        ),
      mutationDenied,
    );
    await probe(
      'W08 same tenant authorized write',
      'positive',
      UA,
      async () => {
        await wrap.save({
          id: PA.id,
          organizationId: A.id,
          description: 'authorized same tenant',
        });
        return raw.findOneBy({ id: PA.id });
      },
      (o, e) =>
        !e &&
        o.description === 'authorized same tenant' &&
        o.organizationId === A.id,
    );
    await probe(
      'W09 real denial rolls back preceding write',
      'transaction',
      UA,
      async () => {
        const before = await raw.findOneBy({ id: PA.id });
        let error;
        try {
          await ds.transaction(async (m) => {
            const w = factory.create(
              m.getRepository(Project),
              'organizationId',
            );
            await w.save({
              id: PA.id,
              organizationId: A.id,
              description: 'must rollback',
            });
            await w.save({
              id: PB.id,
              organizationId: B.id,
              description: 'must deny',
            });
          });
        } catch (e) {
          error = { status: e.getStatus?.(), message: e.message };
        }
        return {
          error,
          before,
          after: await raw.findOneBy({ id: PA.id }),
          foreign: await state(),
        };
      },
      (o) =>
        !!o &&
        o.error?.status === 403 &&
        JSON.stringify(o.before) === JSON.stringify(o.after) &&
        o.foreign.project.organizationId === B.id,
    );
    await probe(
      'W10 full foreign remove wrapper denied',
      'write',
      UA,
      () =>
        mutation((m) =>
          factory
            .create(m.getRepository(Project), 'organizationId')
            .remove({ ...PB }),
        ),
      mutationDenied,
    );
    await probe(
      'W11 soft-delete factory foreign ID',
      'write',
      UA,
      () =>
        mutation((m) =>
          factory
            .createWithSoftDelete(m.getRepository(Project), 'organizationId')
            .softDelete(PB.id, UA.id),
        ),
      mutationDenied,
    );
    await probe(
      'W12 indirect attachment mutation',
      'write',
      UA,
      () =>
        mutation((m) =>
          attachments.save({ ...AB, filename: 'foreign renamed' }, m),
        ),
      mutationDenied,
    );
    await probe(
      'W13 foreign comment delete actual adapter',
      'write',
      UA,
      () =>
        mutation(async (m) => {
          const repo = new TypeormCommentRepository(
            m.getRepository(Comment),
            factory,
          );
          return repo.remove({ ...CB });
        }),
      mutationDenied,
    );
    await probe(
      'W14 bulk indirect delete unsafe manager',
      'write',
      UA,
      () =>
        mutation(async (m) => {
          const own = await m
            .getRepository(Comment)
            .findOneByOrFail({ issueId: IA.id });
          const ids = [own.id, CB.id];
          const result = await factory
            .create(m.getRepository(Project), 'organizationId')
            .getUnsafeManager('synthetic bulk delete characterization')
            .query(
              'DELETE FROM comments WHERE id=ANY($1::uuid[]) RETURNING id',
              [ids],
            );
          assert.equal(result.length, 2);
          return { requestedIds: ids, deletedRows: result };
        }),
      mutationDenied,
    );
    for (let repeat = 0; repeat < 3; repeat++) {
      const gate = barrier(2),
        done = barrier(2);
      await probe(
        'C01 overlap independent tenant transactions ' + repeat,
        'concurrency',
        null,
        async () =>
          Promise.all(
            [UA, UB].map((user) =>
              scoped(user, () =>
                ds.transaction(async (m) => {
                  const pid = (await m.query('select pg_backend_pid() pid'))[0]
                    .pid;
                  await gate();
                  const rows = await factory
                    .create(m.getRepository(Project), 'organizationId')
                    .find();
                  await done();
                  assert.equal(context.getTenantId(), user.organizationId);
                  return {
                    pid,
                    tenant: context.getTenantId(),
                    ids: rows.map((x) => x.id),
                  };
                }),
              ),
            ),
          ),
        (o, e) =>
          !e &&
          o[0].pid !== o[1].pid &&
          o[0].ids.length === 1 &&
          o[0].ids[0] === PA.id &&
          o[1].ids.length === 1 &&
          o[1].ids[0] === PB.id,
      );
    }
    await probe(
      'C02 nested new context restore and throw cleanup',
      'concurrency',
      UA,
      async () => {
        let inner;
        try {
          await scoped(UB, async () => {
            inner = context.getTenantId();
            assert.equal(inner, B.id);
            throw new Error('synthetic nested throw');
          });
        } catch (e) {
          assert.equal(e.message, 'synthetic nested throw');
        }
        return {
          inner,
          outer: context.getTenantId(),
          bypass: context.isBypassEnabled(),
        };
      },
      (o, e) => !e && o.inner === B.id && o.outer === A.id && !o.bypass,
    );
    await probe(
      'C03 nested bypass loses outer privilege',
      'context',
      UA,
      async () => {
        let refused;
        try {
          context.enableBypass('synthetic outer', 'system:c1');
        } catch (e) {
          refused = e.getStatus?.();
        }
        return {
          refused,
          bypass: context.isBypassEnabled(),
          tenant: context.getTenantId(),
        };
      },
      (o, e) => !e && o.refused === 403 && !o.bypass && o.tenant === A.id,
    );
    await probe(
      'C04 detached async inherits privileged context',
      'context',
      UA,
      async () => {
        let release, task;
        const gate = new Promise((r) => (release = r));
        cls.runWith({ ...cls.get() }, () => {
          try {
            context.enableBypass('synthetic detached', 'system:c1');
          } catch (e) {
            assert.equal(e.getStatus(), 403);
          }
          cls.set('bypassTenant', true);
          task = (async () => {
            await gate;
            return {
              bypass: context.isBypassEnabled(),
              rows: await wrap.find(),
            };
          })();
        });
        release();
        const inherited = await task;
        return { inherited };
      },
      (o, e) =>
        !e &&
        !o.inherited.bypass &&
        !o.inherited.rows.some((x) => x.id === PB.id),
    );
    await probe(
      'C05 context outside request clean',
      'context',
      null,
      () => ({
        tenant: context.getTenantId(),
        bypass: context.isBypassEnabled(),
      }),
      (o, e) => !e && !o.tenant && !o.bypass,
    );
    await probe(
      'C06 bypass throw without interceptor finally',
      'context',
      UA,
      async () => {
        try {
          context.enableBypass('synthetic failed work', 'system:c1');
        } catch (e) {
          assert.equal(e.getStatus(), 403);
        }
        return { afterThrow: context.isBypassEnabled() };
      },
      (o, e) => !e && !o.afterThrow,
    );
    const Redis = require(DEP + 'ioredis'),
      { Queue } = require(DEP + 'bullmq');
    const { AuditLogsService } = src('audit/audit-logs.service.ts'),
      { AuditLogsBypassWriterAdapter } = src(
        'audit/adapters/audit-logs-bypass-writer.adapter.ts',
      );
    const redis = new Redis(process.env.TEST_REDIS_URL, {
      maxRetriesPerRequest: 1,
    });
    const redisUrl = new URL(process.env.TEST_REDIS_URL),
      connection = {
        host: redisUrl.hostname,
        port: Number(redisUrl.port),
        password: decodeURIComponent(redisUrl.password),
      };
    const queueName = 'c1-audit-' + randomUUID(),
      queues = [];
    const acl = 'c1_deny_' + randomUUID().replace(/-/g, '');
    try {
      await probe(
        'A01 bound writer real Redis admission',
        'audit',
        UA,
        async () => {
          const before = await ds.getRepository(AuditLog).count();
          const q = new Queue(queueName, { connection });
          queues.push(q);
          await new AuditLogsBypassWriterAdapter(
            new AuditLogsService(q),
          ).recordBypass('TENANT_BYPASS_ENABLED', {
            userId: UA.id,
            tenantId: A.id,
            reason: 'synthetic diagnostic admission',
          });
          const jobs = await q.getJobs(['wait']);
          assert.equal(jobs.length, 1);
          let refusal;
          try {
            context.enableBypass('synthetic accepted diagnostic', UA.id);
          } catch (error) {
            refusal = error.getStatus?.();
          }
          return {
            queueAccepted: true,
            postgresAuditRowsBefore: before,
            postgresAuditRowsAfter: await ds.getRepository(AuditLog).count(),
            refusal,
            bypass: context.isBypassEnabled(),
            foreign: await wrap.findOneBy({ id: PB.id }),
          };
        },
        (o, e) =>
          !e &&
          o.queueAccepted &&
          o.refusal === 403 &&
          !o.bypass &&
          o.foreign === null &&
          o.postgresAuditRowsBefore === o.postgresAuditRowsAfter,
      );
      await redis.call(
        'ACL',
        'SETUSER',
        acl,
        'on',
        '>synthetic-c1-audit',
        '~*',
        '+@all',
        '-eval',
        '-evalsha',
      );
      await probe(
        'A02 real Redis write refusal swallowed; bypass still enabled',
        'audit',
        UA,
        async () => {
          const restricted = {
            ...connection,
            username: acl,
            password: 'synthetic-c1-audit',
            maxRetriesPerRequest: 1,
          };
          const check = new Redis(restricted);
          let luaError;
          try {
            await check.eval('return 1', 0);
          } catch (error) {
            luaError = error.message;
          } finally {
            await check.quit();
          }
          assert(/NOPERM/.test(luaError));
          const q = new Queue(queueName + '-denied', {
            connection: restricted,
          });
          queues.push(q);
          await new AuditLogsBypassWriterAdapter(
            new AuditLogsService(q),
          ).recordBypass('TENANT_BYPASS_ENABLED', {
            userId: UA.id,
            tenantId: A.id,
            reason: 'synthetic actual queue refusal',
          });
          let refusal;
          try {
            context.enableBypass('synthetic rejected diagnostic', UA.id);
          } catch (error) {
            refusal = error.getStatus?.();
          }
          return {
            luaError,
            refusal,
            bypass: context.isBypassEnabled(),
            foreign: await wrap.findOneBy({ id: PB.id }),
          };
        },
        (o, e) =>
          !e &&
          o.refusal === 403 &&
          !o.bypass &&
          o.foreign === null &&
          /NOPERM/.test(o.luaError),
      );
    } finally {
      for (const q of queues) {
        if (q.name === queueName) await q.obliterate({ force: true });
        await q.close();
      }
      await redis.call('ACL', 'DELUSER', acl);
      await redis.quit();
    }

    if (process.env.ZENITH_AUDIT_SELECTION === '1')
      await require('./tenant-audit-boundaries.cjs')({
        ds,
        setupDs,
        factory,
        context,
        cls,
        scoped,
        probe,
        UA,
        UB,
        A,
        B,
        PA,
        PB,
        src,
      });
    if (process.env.ZENITH_PERSISTENCE_SELECTION === '1')
      await require('./tenant-persistence-boundaries.cjs')({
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
      });
    const expected =
      45 +
      (process.env.ZENITH_AUDIT_SELECTION === '1' ? 16 : 0) +
      (process.env.ZENITH_PERSISTENCE_SELECTION === '1' ? 32 : 0);
    assert.equal(records.length, expected);
    assert(!records.some((r) => r.error?.code === 'ERR_ASSERTION'));
    assert.equal(records.filter((x) => x.category === 'concurrency').length, 4);
    assert.equal(
      records.filter((x) => x.name.startsWith('W09'))[0].securityResult,
      'PASS',
    );
    const summary = {
      expected,
      executed: records.length,
      securityPass: records.filter((x) => x.securityResult === 'PASS').length,
      securityFail: records.filter((x) => x.securityResult === 'FAIL').length,
      setupFailures: 0,
      role: identity.current_user,
      sourceHead:
        process.env.ZENITH_CANDIDATE_SHA ||
        'uncommitted snapshot; see source manifest',
      certification: false,
      classification:
        'after-fix observations; all required security outcomes must pass before acceptance',
      records,
    };
    fs.writeFileSync(
      E + '/CHARACTERIZATION.json',
      JSON.stringify(summary, null, 2),
    );
    assert.equal(
      summary.securityFail,
      0,
      JSON.stringify(records.filter((r) => r.securityResult !== 'PASS')),
    );
    console.log(JSON.stringify({ ...summary, records: undefined }));
  } finally {
    await setupDs.destroy();
    await ds.destroy();
    assert(!cls.isActive());
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

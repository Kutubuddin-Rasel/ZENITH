const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { Client } = require('pg');
const { createServer, connect } = require('node:net');
const { TenantDataSource } = require(
  process.cwd() + '/src/database/tenant-data-source.ts',
);

module.exports = async function requiredAuditCases({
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
}) {
  const { PostgresRequiredAuditAdapter } = src(
    'audit/adapters/postgres-required-audit.adapter.ts',
  );
  const { Project } = src('projects/entities/project.entity.ts');
  const { AuditLog, AuditEventType } = src(
    'audit/entities/audit-log.entity.ts',
  );
  const { AuditService } = src('audit/services/audit.service.ts');
  const { TenantQueryFilter } = src(
    'core/tenant/repository/tenant-query.filter.ts',
  );
  const audit = new PostgresRequiredAuditAdapter(ds, context, factory);
  const repo = factory.create(ds.getRepository(Project), 'organizationId');
  const raw = ds.getRepository(Project),
    logs = ds.getRepository(AuditLog);
  const digest = (value) =>
    createHash('sha256')
      .update(
        JSON.stringify(
          Object.fromEntries(
            Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
          ),
        ),
      )
      .digest('hex');
  const intent = (patch, extra = {}) => ({
    operationId: randomUUID(),
    actorId: UA.id,
    organizationId: A.id,
    action: 'project.security-control',
    resourceType: 'project',
    resourceId: PA.id,
    reason: 'security-control',
    mode: 'mutation',
    expiresAt: new Date(Date.now() + 60000),
    inputDigest: digest(patch),
    ...extra,
  });
  const checked = async (name, fn) =>
    probe(
      name,
      'required-audit',
      UA,
      fn,
      (value, error) => !error && value === true,
    );
  const setupUrl = new URL(process.env.ZENITH_TEST_SETUP_DATABASE_URL);
  assert(['localhost', '127.0.0.1', '[::1]'].includes(setupUrl.hostname));
  assert.equal(setupUrl.pathname, '/zenith_test_a3');
  const setup = new Client({ connectionString: setupUrl.href });
  await setup.connect();
  assert.notEqual(
    (await setup.query('SELECT current_user role')).rows[0].role,
    'zenith_c2_app',
  );
  const denyInsertion = async (work) => {
    await setup.query('REVOKE INSERT ON audit_logs FROM zenith_c2_app');
    try {
      return await work();
    } finally {
      await setup.query('GRANT INSERT ON audit_logs TO zenith_c2_app');
    }
  };
  const fails = async (work, status) => {
    let failure;
    try {
      await work();
    } catch (error) {
      failure = error;
    }
    assert(failure);
    if (status) assert.equal(failure.getStatus?.(), status);
    return failure;
  };
  let accepted, acceptedPatch;
  try {
    await checked(
      'D19-01 mutation and held acceptance commit atomically',
      async () => {
        acceptedPatch = { id: PA.id, description: 'required-audit committed' };
        accepted = intent(acceptedPatch);
        const result = await repo.saveWithRequiredAudit(
          acceptedPatch,
          accepted,
          audit,
        );
        const row = await logs.findOneByOrFail({ id: accepted.operationId });
        assert.equal(result.description, acceptedPatch.description);
        assert(row.isRetained);
        assert.equal(row.expiresAt, null);
        assert.equal(row.metadata.actorType, 'HUMAN');
        assert.equal(row.metadata.decision, 'accepted');
        assert.equal(row.metadata.scope, 'TENANT');
        assert.equal(row.userId, UA.id);
        assert.equal(row.organizationId, A.id);
        return true;
      },
    );
    await checked(
      'D19-02 rollback preserves mutation and removes acceptance',
      async () => {
        const before = await raw.findOneByOrFail({ id: PA.id });
        const patch = { id: PA.id, description: 'must rollback' },
          request = intent(patch);
        const sentinel = new Error('controlled operation failure');
        await fails(() =>
          ds.transaction(async (manager) => {
            await audit.accept(manager, request);
            await factory
              .create(manager.getRepository(Project), 'organizationId')
              .save(patch);
            throw sentinel;
          }),
        );
        assert.deepEqual(await raw.findOneByOrFail({ id: PA.id }), before);
        assert.equal(await logs.countBy({ id: request.operationId }), 0);
        return true;
      },
    );
    await checked(
      'D19-03 actual audit INSERT refusal prevents mutation',
      async () => {
        const patch = {
            id: PA.id,
            description: 'must not commit without INSERT',
          },
          request = intent(patch),
          before = await raw.findOneByOrFail({ id: PA.id });
        await denyInsertion(() =>
          fails(() => repo.saveWithRequiredAudit(patch, request, audit), 503),
        );
        assert.deepEqual(await raw.findOneByOrFail({ id: PA.id }), before);
        assert.equal(await logs.countBy({ id: request.operationId }), 0);
        return true;
      },
    );
    await checked(
      'D19-04 committed read acceptance precedes protected release',
      async () => {
        const request = intent(
          {},
          { mode: 'read', action: 'project.authorized-export' },
        );
        const observer = new Client({
          connectionString: process.env.ZENITH_TEST_FIXTURE_DATABASE_URL,
        });
        await observer.connect();
        try {
          const result = await repo.findOneWithRequiredAudit(request, audit);
          assert.equal(result.id, PA.id);
          const row = (
            await observer.query(
              'SELECT id,metadata,"isRetained","expiresAt" FROM audit_logs WHERE id=$1',
              [request.operationId],
            )
          ).rows[0];
          assert.equal(row.id, request.operationId);
          assert.equal(row.metadata.decision, 'accepted');
          assert.equal(row.metadata.mode, 'read');
          assert(row.isRetained);
          assert.equal(row.expiresAt, null);
        } finally {
          await observer.end();
        }
        return true;
      },
    );
    await checked(
      'D19-05 failed read acceptance releases no protected result',
      async () => {
        const request = intent({}, { mode: 'read' });
        let released = false;
        await denyInsertion(() =>
          fails(async () => {
            await repo.findOneWithRequiredAudit(request, audit);
            released = true;
          }, 503),
        );
        assert.equal(released, false);
        assert.equal(await logs.countBy({ id: request.operationId }), 0);
        return true;
      },
    );
    await checked(
      'D19-06 offline PostgreSQL audit authority denies',
      async () => {
        const offline = new TenantDataSource(
          {
            type: 'postgres',
            host: '127.0.0.1',
            port: 1,
            username: 'zenith_c2_app',
            password: 'synthetic-c2-app-only',
            database: 'zenith_test_a3',
            synchronize: false,
          },
          context,
        );
        const unavailable = new PostgresRequiredAuditAdapter(
          offline,
          context,
          factory,
        );
        await fails(
          () =>
            repo.findOneWithRequiredAudit(
              intent({}, { mode: 'read' }),
              unavailable,
            ),
          503,
        );
        const before = await raw.findOneByOrFail({ id: PA.id }),
          patch = { id: PA.id, description: 'unavailable' };
        await fails(
          () => repo.saveWithRequiredAudit(patch, intent(patch), unavailable),
          503,
        );
        assert.deepEqual(await raw.findOneByOrFail({ id: PA.id }), before);
        return true;
      },
    );
    await checked(
      'D19-07 stable replay reconciles without repeating a mutation',
      async () => {
        await repo.save({ id: PA.id, description: 'later authorized value' });
        const result = await repo.saveWithRequiredAudit(
          acceptedPatch,
          accepted,
          audit,
        );
        assert.equal(result.description, 'later authorized value');
        assert.equal(await logs.countBy({ id: accepted.operationId }), 1);
        return true;
      },
    );
    await checked(
      'D19-08 operation identity rejects different input or actor',
      async () => {
        const patch = { id: PA.id, description: 'conflicting input' };
        await fails(
          () =>
            repo.saveWithRequiredAudit(
              patch,
              { ...accepted, inputDigest: digest(patch) },
              audit,
            ),
          409,
        );
        await fails(
          () => audit.lookup({ ...accepted, action: 'different.action' }),
          409,
        );
        await fails(() => audit.lookup({ ...accepted, actorId: UB.id }), 403);
        return true;
      },
    );
    await checked(
      'D19-09 concurrent duplicates use distinct PostgreSQL connections',
      async () => {
        const patch = { id: PA.id, description: 'concurrent once' },
          request = intent(patch);
        let arrived = 0,
          release;
        const barrier = new Promise((resolve) => {
          release = resolve;
        });
        const results = await Promise.all(
          [0, 1].map(() =>
            scoped(UA, () =>
              ds.transaction(async (manager) => {
                const pid = (
                  await manager.query('SELECT pg_backend_pid() pid')
                )[0].pid;
                if (++arrived === 2) release();
                await barrier;
                const receipt = await audit.accept(manager, request);
                if (!receipt.replay)
                  await factory
                    .create(manager.getRepository(Project), 'organizationId')
                    .save(patch);
                return { pid, replay: receipt.replay };
              }),
            ),
          ),
        );
        assert.notEqual(results[0].pid, results[1].pid);
        assert.equal(results.filter((row) => row.replay).length, 1);
        assert.equal(await logs.countBy({ id: request.operationId }), 1);
        assert.equal(
          (await raw.findOneByOrFail({ id: PA.id })).description,
          patch.description,
        );
        return true;
      },
    );
    await checked(
      'D19-10 concurrent conflicting operation identity rejects the loser',
      async () => {
        const operationId = randomUUID();
        const descriptions = ['candidate-one', 'candidate-two'];
        const results = await Promise.all(
          descriptions.map((description) =>
            scoped(UA, async () => {
              const patch = { id: PA.id, description },
                request = intent(patch, { operationId });
              try {
                await repo.saveWithRequiredAudit(patch, request, audit);
                return { description, accepted: true };
              } catch (error) {
                assert.equal(error.getStatus?.(), 409);
                return { description, accepted: false };
              }
            }),
          ),
        );
        assert.equal(results.filter((row) => row.accepted).length, 1);
        assert.equal(
          (await raw.findOneByOrFail({ id: PA.id })).description,
          results.find((row) => row.accepted).description,
        );
        assert.equal(await logs.countBy({ id: operationId }), 1);
        return true;
      },
    );
    await checked(
      'D19-11 detached context revocation invalidates retained capability',
      async () => {
        let release;
        const barrier = new Promise((resolve) => {
          release = resolve;
        });
        let child;
        await cls.runWith({}, async () => {
          context.setTenantId(A.id);
          context.setActorId(UA.id);
          const revoke = context.scopeRevoker();
          child = cls.runWith({ ...cls.get() }, async () => {
            await barrier;
            return fails(
              () =>
                repo.findOneWithRequiredAudit(
                  intent({}, { mode: 'read' }),
                  audit,
                ),
              403,
            );
          });
          revoke();
          release();
          await child;
        });
        assert.equal(context.getTenantId(), A.id);
        return true;
      },
    );
    await checked(
      'D19-12 actor scope reason and lifetime are mandatory',
      async () => {
        for (const extra of [
          { actorId: UB.id },
          { organizationId: B.id },
          { expiresAt: new Date(0) },
          { reason: 'arbitrary secret text' },
          { resourceId: PB.id },
          { operationId: 'invalid' },
        ]) {
          await fails(
            () => audit.acceptRead(intent({}, { mode: 'read', ...extra })),
            403,
          );
        }
        await fails(() => audit.accept(ds.manager, intent({})), 403);
        return true;
      },
    );
    await checked(
      'D19-13 retention cleanup preserves held and foreign records',
      async () => {
        const expired = new Date(Date.now() - 60000);
        const ordinary = await logs.save({
          organizationId: A.id,
          eventType: AuditEventType.DATA_EXPORT,
          description: 'ordinary expiry',
          expiresAt: expired,
          isRetained: false,
        });
        const heldExpired = await logs.save({
          organizationId: A.id,
          eventType: AuditEventType.DATA_EXPORT,
          description: 'held expiry',
          expiresAt: expired,
          isRetained: true,
        });
        const foreign = await setupDs.getRepository(AuditLog).save({
          organizationId: B.id,
          eventType: AuditEventType.DATA_EXPORT,
          description: 'foreign expiry',
          expiresAt: expired,
          isRetained: false,
        });
        await new AuditService(
          logs,
          ds.getRepository(src('users/entities/user.entity.ts').User),
          undefined,
          new TenantQueryFilter(context),
        ).cleanupExpiredLogs();
        assert.equal(await logs.countBy({ id: ordinary.id }), 0);
        assert.equal(await logs.countBy({ id: heldExpired.id }), 1);
        assert.equal(
          await setupDs.getRepository(AuditLog).countBy({ id: foreign.id }),
          1,
        );
        assert.equal(await logs.countBy({ id: accepted.operationId }), 1);
        return true;
      },
    );
    await checked(
      'D19-14 read replay revalidates present persisted ownership',
      async () => {
        const request = intent({}, { mode: 'read' });
        await repo.findOneWithRequiredAudit(request, audit);
        await setupDs
          .getRepository(Project)
          .update(PA.id, { organizationId: B.id });
        try {
          await fails(() => repo.findOneWithRequiredAudit(request, audit), 403);
        } finally {
          await setupDs
            .getRepository(Project)
            .update(PA.id, { organizationId: A.id });
        }
        assert.equal(await logs.countBy({ id: request.operationId }), 1);
        return true;
      },
    );
    await checked(
      'D19-15 lost COMMIT acknowledgement reconciles authoritative state',
      async () => {
        const sockets = new Set();
        let armed = false,
          dropped = false;
        const proxy = createServer((client) => {
          const backend = connect({
            host: '127.0.0.1',
            port: Number(process.env.DATABASE_PORT),
          });
          sockets.add(client);
          sockets.add(backend);
          let front = Buffer.alloc(0),
            back = Buffer.alloc(0),
            startup = true,
            commit = false,
            mutationSeen = false;
          const close = () => {
            client.destroy();
            backend.destroy();
            sockets.delete(client);
            sockets.delete(backend);
          };
          client.on('error', close);
          backend.on('error', close);
          client.on('close', close);
          backend.on('close', close);
          client.on('data', (chunk) => {
            front = Buffer.concat([front, chunk]);
            while (front.length >= (startup ? 4 : 5)) {
              const size = startup
                ? front.readInt32BE(0)
                : 1 + front.readInt32BE(1);
              if (front.length < size) break;
              const packet = front.subarray(0, size);
              front = front.subarray(size);
              if (
                !startup &&
                packet[0] === 80 &&
                /UPDATE "projects"/i.test(packet.subarray(5).toString())
              )
                mutationSeen = true;
              if (
                !startup &&
                packet[0] === 81 &&
                /^COMMIT\b/i.test(packet.subarray(5).toString()) &&
                armed &&
                mutationSeen &&
                !dropped
              )
                commit = true;
              startup = false;
              backend.write(packet);
            }
          });
          backend.on('data', (chunk) => {
            back = Buffer.concat([back, chunk]);
            while (back.length >= 5) {
              const size = 1 + back.readInt32BE(1);
              if (back.length < size) break;
              const packet = back.subarray(0, size);
              back = back.subarray(size);
              if (commit && packet[0] === 90) {
                dropped = true;
                close();
                return;
              }
              client.write(packet);
            }
          });
        });
        await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve));
        const proxyDs = new TenantDataSource(
          {
            ...ds.options,
            host: '127.0.0.1',
            port: proxy.address().port,
            replication: undefined,
          },
          context,
        );
        try {
          await proxyDs.initialize();
          const proxied = factory.create(
            proxyDs.getRepository(Project),
            'organizationId',
          );
          const proxiedAudit = new PostgresRequiredAuditAdapter(
            proxyDs,
            context,
            factory,
          );
          const patch = {
              id: PA.id,
              description: 'committed despite lost acknowledgement',
            },
            request = intent(patch);
          armed = true;
          await fails(
            () => proxied.saveWithRequiredAudit(patch, request, proxiedAudit),
            503,
          );
          assert(dropped);
          assert.equal(
            (await raw.findOneByOrFail({ id: PA.id })).description,
            patch.description,
          );
          assert.equal(await logs.countBy({ id: request.operationId }), 1);
          await repo.save({
            id: PA.id,
            description: 'later authorized after uncertain commit',
          });
          assert.equal(
            (await proxied.saveWithRequiredAudit(patch, request, proxiedAudit))
              .description,
            'later authorized after uncertain commit',
          );
          assert.equal(await logs.countBy({ id: request.operationId }), 1);
        } finally {
          if (proxyDs.isInitialized) await proxyDs.destroy();
          sockets.forEach((socket) => socket.destroy());
          await new Promise((resolve) => proxy.close(resolve));
        }
        return true;
      },
    );
    await checked(
      'D19-16 overlapping audit outages commit neither tenant mutation',
      async () => {
        const before = await Promise.all(
          [PA, PB].map((project) =>
            setupDs.getRepository(Project).findOneByOrFail({ id: project.id }),
          ),
        );
        const requests = [
          intent({ id: PA.id, description: 'outage A' }),
          intent(
            { id: PB.id, description: 'outage B' },
            { actorId: UB.id, organizationId: B.id, resourceId: PB.id },
          ),
        ];
        const runners = [ds.createQueryRunner(), ds.createQueryRunner()];
        const pids = [];
        let arrived = 0,
          release;
        const barrier = new Promise((resolve) => {
          release = resolve;
        });
        try {
          await denyInsertion(async () => {
            const outcomes = await Promise.allSettled(
              runners.map((runner, index) =>
                scoped(index === 0 ? UA : UB, async () => {
                  await runner.connect();
                  await runner.startTransaction();
                  pids[index] = (
                    await runner.query('SELECT pg_backend_pid() pid')
                  )[0].pid;
                  arrived++;
                  if (arrived === 2) release();
                  await barrier;
                  await factory
                    .create(
                      runner.manager.getRepository(Project),
                      'organizationId',
                    )
                    .saveWithRequiredAudit(
                      {
                        id: index === 0 ? PA.id : PB.id,
                        description: index === 0 ? 'outage A' : 'outage B',
                      },
                      requests[index],
                      audit,
                    );
                  await runner.commitTransaction();
                }),
              ),
            );
            assert.equal(new Set(pids).size, 2);
            assert(
              outcomes.every(
                (outcome) =>
                  outcome.status === 'rejected' &&
                  outcome.reason.getStatus?.() === 503,
              ),
            );
          });
        } finally {
          await Promise.all(
            runners.map(async (runner) => {
              if (runner.isTransactionActive)
                await runner.rollbackTransaction();
              await runner.release();
            }),
          );
        }
        assert.deepEqual(
          await Promise.all(
            [PA, PB].map((project) =>
              setupDs
                .getRepository(Project)
                .findOneByOrFail({ id: project.id }),
            ),
          ),
          before,
        );
        assert.equal(
          await logs.countBy({
            id: require('typeorm').In(
              requests.map((request) => request.operationId),
            ),
          }),
          0,
        );
        return true;
      },
    );
  } finally {
    await setup.end();
  }
};

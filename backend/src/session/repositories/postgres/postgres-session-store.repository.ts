import {
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import {
  DataSource,
  DeepPartial,
  EntityManager,
  FindOptionsWhere,
  LessThan,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { TargetAuthorizationService } from '../../../core/auth/authorization/target-authorization.service';
import type { CurrentAuthorizationActor } from '../../../core/auth/authorization/authorization-target';
import {
  REQUIRED_AUDIT_TOKEN,
  type RequiredAuditPort,
  type RequiredAuditIntent,
} from '../../../audit';
import { Session, SessionStatus } from '../../entities/session.entity';
import { ISessionStore } from '../abstract/session-store.repository';
import {
  TenantRepository,
  TenantRepositoryFactory,
} from '../../../core/tenant';

@Injectable()
export class PostgresSessionStoreRepository extends ISessionStore {
  private readonly repo: TenantRepository<Session>;

  constructor(
    @InjectRepository(Session) repo: Repository<Session>,
    private readonly factory: TenantRepositoryFactory,
    private readonly database: DataSource,
    private readonly authorization: TargetAuthorizationService,
    @Inject(REQUIRED_AUDIT_TOKEN) private readonly audit: RequiredAuditPort,
  ) {
    super();
    this.repo = factory.create(repo, 'organizationId');
  }

  async persist(data: DeepPartial<Session>): Promise<Session> {
    if (typeof data.userId !== 'string' || data.id !== undefined)
      throw new ForbiddenException('Fresh owned session is required');
    await this.authorization.currentActor(data.userId);
    return this.repo.save(this.repo.create(data));
  }

  findActiveById(sessionId: string): Promise<Session | null> {
    return this.readOne(sessionId, true);
  }
  findById(sessionId: string): Promise<Session | null> {
    return this.readOne(sessionId, false);
  }

  async updateBySessionId(
    sessionId: string,
    patch: Partial<Session>,
  ): Promise<void> {
    this.mutablePatch(patch);
    const actor = await this.authorization.currentActor();
    try {
      await this.database.transaction(async (manager) => {
        const current = await this.lockActor(manager, actor);
        const sessions = this.scoped(manager);
        const session = await sessions.findOne({
          where: { sessionId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!session) throw new ForbiddenException('Session is unavailable');
        if (
          patch.terminatedBy !== undefined &&
          patch.terminatedBy !== null &&
          patch.terminatedBy !== current.id
        )
          throw new ForbiddenException('Session actor mismatch');
        if (session.userId !== current.id)
          await this.accept(
            manager,
            current,
            'mutation',
            'session.admin.update',
            'session',
            session.id,
            patch,
          );
        await sessions.update(
          { sessionId },
          patch as Parameters<Repository<Session>['update']>[1],
        );
      });
    } catch (error) {
      this.unavailable(error);
    }
  }

  async updateActiveByUser(
    userId: string,
    patch: Partial<Session>,
  ): Promise<void> {
    this.mutablePatch(patch);
    const actor = await this.authorization.currentActor();
    try {
      await this.database.transaction(async (manager) => {
        const current = await this.lockActor(manager, actor);
        const users: Array<{ id: string }> = await manager.query(
          'SELECT id FROM users WHERE id=$1 AND "organizationId"=$2 FOR SHARE',
          [userId, current.organizationId],
        );
        if (users.length !== 1)
          throw new ForbiddenException(
            'Session user unavailable in the current tenant',
          );
        if (userId !== current.id)
          await this.accept(
            manager,
            current,
            'mutation',
            'session.admin.update-user',
            'organization',
            current.organizationId,
            { userId, patch },
          );
        await this.scoped(manager).update(
          { userId, status: SessionStatus.ACTIVE },
          patch as Parameters<Repository<Session>['update']>[1],
        );
      });
    } catch (error) {
      this.unavailable(error);
    }
  }

  findActiveByUser(
    userId: string,
    exceptSessionId?: string,
  ): Promise<Session[]> {
    const where: FindOptionsWhere<Session> = {
      userId,
      status: SessionStatus.ACTIVE,
    };
    if (exceptSessionId) where.sessionId = Not(exceptSessionId);
    return this.userRead(
      userId,
      'session.admin.read-user',
      { userId, exceptSessionId },
      (sessions) => sessions.find({ where, order: { lastActivity: 'DESC' } }),
    );
  }
  findRecentActiveByUser(userId: string, since: Date): Promise<Session[]> {
    return this.userRead(
      userId,
      'session.admin.read-recent',
      { userId, since },
      (sessions) =>
        sessions.find({
          where: {
            userId,
            status: SessionStatus.ACTIVE,
            createdAt: MoreThan(since),
          },
        }),
    );
  }
  countActiveByUser(userId: string): Promise<number> {
    return this.userRead(
      userId,
      'session.admin.count-user',
      { userId },
      (sessions) =>
        sessions.count({ where: { userId, status: SessionStatus.ACTIVE } }),
    );
  }
  findAllActive(): Promise<Session[]> {
    return this.userRead(undefined, 'session.admin.read-all', {}, (sessions) =>
      sessions.find({ where: { status: SessionStatus.ACTIVE } }),
    );
  }
  findExpiredActive(now: Date): Promise<Session[]> {
    return this.userRead(
      undefined,
      'session.admin.read-expired',
      { now },
      (sessions) =>
        sessions.find({
          where: { status: SessionStatus.ACTIVE, expiresAt: LessThan(now) },
        }),
    );
  }
  countByStatus(status: SessionStatus): Promise<number> {
    return this.userRead(
      undefined,
      'session.admin.count-status',
      { status },
      (sessions) => sessions.count({ where: { status } }),
    );
  }
  countSuspicious(): Promise<number> {
    return this.userRead(
      undefined,
      'session.admin.count-suspicious',
      {},
      (sessions) => sessions.count({ where: { isSuspicious: true } }),
    );
  }
  countLocked(): Promise<number> {
    return this.userRead(
      undefined,
      'session.admin.count-locked',
      {},
      (sessions) => sessions.count({ where: { isLocked: true } }),
    );
  }

  private async readOne(
    sessionId: string,
    active: boolean,
  ): Promise<Session | null> {
    const actor = await this.authorization.currentActor();
    try {
      return await this.database.transaction(async (manager) => {
        const current = await this.lockActor(manager, actor);
        const session = await this.scoped(manager).findOne({
          where: {
            sessionId,
            ...(active ? { status: SessionStatus.ACTIVE } : {}),
          },
          relations: ['user'],
        });
        if (session && session.userId !== current.id)
          await this.accept(
            manager,
            current,
            'read',
            'session.admin.read',
            'session',
            session.id,
            { sessionId, active },
          );
        return session;
      });
    } catch (error) {
      return this.unavailable(error);
    }
  }

  private async userRead<T>(
    userId: string | undefined,
    action: string,
    input: unknown,
    read: (sessions: TenantRepository<Session>) => Promise<T>,
  ): Promise<T> {
    const actor = await this.authorization.currentActor();
    try {
      return await this.database.transaction(async (manager) => {
        const current = await this.lockActor(manager, actor);
        if (userId !== current.id)
          await this.accept(
            manager,
            current,
            'read',
            action,
            'organization',
            current.organizationId,
            input,
          );
        return read(this.scoped(manager));
      });
    } catch (error) {
      return this.unavailable(error);
    }
  }

  private scoped(manager: EntityManager): TenantRepository<Session> {
    return this.factory.create(
      manager.getRepository(Session),
      'organizationId',
    );
  }

  private async lockActor(
    manager: EntityManager,
    actor: CurrentAuthorizationActor,
  ): Promise<CurrentAuthorizationActor> {
    const rows: CurrentAuthorizationActor[] = await manager.query(
      'SELECT id, "organizationId", "isSuperAdmin" FROM users WHERE id=$1 AND "organizationId"=$2 AND "isActive"=true FOR SHARE',
      [actor.id, actor.organizationId],
    );
    if (!rows[0])
      throw new ForbiddenException('Current tenant actor is required');
    return rows[0];
  }

  private async accept(
    manager: EntityManager,
    actor: CurrentAuthorizationActor,
    mode: RequiredAuditIntent['mode'],
    action: string,
    resourceType: 'session' | 'organization',
    resourceId: string,
    input: unknown,
  ): Promise<void> {
    if (!actor.isSuperAdmin)
      throw new ForbiddenException('Current tenant administrator is required');
    await this.audit.accept(manager, {
      operationId: randomUUID(),
      actorId: actor.id,
      organizationId: actor.organizationId,
      action,
      resourceType,
      resourceId,
      reason: 'security-control',
      mode,
      expiresAt: new Date(Date.now() + 30000),
      inputDigest: createHash('sha256')
        .update(JSON.stringify(input))
        .digest('hex'),
    });
  }

  private mutablePatch(patch: Partial<Session>): void {
    if (
      patch.id !== undefined ||
      patch.userId !== undefined ||
      patch.user !== undefined ||
      patch.sessionId !== undefined
    )
      throw new ForbiddenException('Session ownership is immutable');
  }

  private unavailable(error: unknown): never {
    if (error instanceof ForbiddenException) throw error;
    throw new ServiceUnavailableException(
      'Session authority or audit acceptance is unavailable',
    );
  }
}

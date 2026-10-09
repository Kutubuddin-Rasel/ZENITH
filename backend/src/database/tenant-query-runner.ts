import { ForbiddenException } from '@nestjs/common';
import { Transform, TransformCallback } from 'stream';
import { AsyncResource } from 'async_hooks';
import { PostgresDriver } from 'typeorm/driver/postgres/PostgresDriver';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import type { IsolationLevel } from 'typeorm/driver/types/IsolationLevel';
import type { QueryResult } from 'typeorm/query-runner/QueryResult';
import type { ReadStream } from 'typeorm/platform/PlatformTools';
import type { PoolClient, Submittable } from 'pg';
import type { ITenantContextReader } from '../core/tenant/interfaces/tenant.interfaces';

export type AuthScopeKind =
  | 'user-id'
  | 'user-email'
  | 'session-id'
  | 'session-token'
  | 'verification-token'
  | 'api-prefix'
  | 'api-id'
  | 'heartbeat'
  | 'registration';

/** Only runtime connections use this runner; migrations keep TypeORM's runner. */
export class TenantQueryRunner extends PostgresQueryRunner {
  private tenant = '';
  private authKind = '';
  private authValue = '';
  private authAux = '';
  private statementActive = false;
  private pendingStatement: Promise<void> = Promise.resolve();
  private streaming?: Transform;
  private streamCleanup?: Promise<void>;

  constructor(
    driver: PostgresDriver,
    private readonly reader: ITenantContextReader,
  ) {
    super(driver, 'master');
  }

  private currentTenant(): string {
    const tenant = this.reader.getTenantId();
    if (
      this.reader.isBypassEnabled() ||
      (tenant !== undefined &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          tenant,
        ))
    )
      throw new ForbiddenException('Invalid database tenant identity');
    return tenant?.toLowerCase() ?? '';
  }

  private assertIdentity(): void {
    if (this.currentTenant() !== this.tenant)
      throw new ForbiddenException(
        'Database transaction identity changed or expired',
      );
  }

  private async assertScope(): Promise<void> {
    this.assertIdentity();
    const rows = (await super.query(
      "SELECT current_setting('app.current_tenant', true) = $1 AND current_setting('app.scope_xid', true) = pg_current_xact_id_if_assigned()::text AND current_setting('app.auth_kind', true) = $2 AND current_setting('app.auth_value', true) = $3 AND current_setting('app.auth_aux', true) = $4 AS valid",
      [this.tenant, this.authKind, this.authValue, this.authAux],
    )) as Array<{ valid: boolean }>;
    if (rows.length !== 1 || rows[0].valid !== true)
      throw new ForbiddenException('Database transaction scope was replaced');
  }

  override async startTransaction(
    isolationLevel?: IsolationLevel,
  ): Promise<void> {
    if (this.streaming)
      throw new ForbiddenException('A database stream is active');
    if (this.transactionDepth > 0) {
      await this.assertScope();
      await this.broadcaster.broadcast('BeforeTransactionStart');
      await super.query(`SAVEPOINT typeorm_${this.transactionDepth}`);
      this.transactionDepth++;
      await this.broadcaster.broadcast('AfterTransactionStart');
      return;
    }
    this.tenant = this.currentTenant();
    this.authKind = this.authValue = this.authAux = '';
    await this.broadcaster.broadcast('BeforeTransactionStart');
    await super.query('START TRANSACTION');
    this.isTransactionActive = true;
    this.transactionDepth = 1;
    try {
      if (isolationLevel) {
        if (
          ![
            'READ UNCOMMITTED',
            'READ COMMITTED',
            'REPEATABLE READ',
            'SERIALIZABLE',
          ].includes(isolationLevel)
        )
          throw new ForbiddenException('Invalid transaction isolation level');
        await super.query(`SET TRANSACTION ISOLATION LEVEL ${isolationLevel}`);
      }
      await super.query(
        "SELECT set_config('app.current_tenant', $1, true), set_config('app.scope_xid', pg_current_xact_id()::text, true), set_config('app.auth_kind', '', true), set_config('app.auth_value', '', true), set_config('app.auth_aux', '', true)",
        [this.tenant],
      );
      await this.broadcaster.broadcast('AfterTransactionStart');
    } catch (error) {
      await this.rollbackTransaction();
      throw error;
    }
  }

  async setAuthScope(
    kind: AuthScopeKind,
    value: string,
    auxiliary = '',
  ): Promise<void> {
    if (
      !this.isTransactionActive ||
      this.transactionDepth !== 1 ||
      this.authKind
    )
      throw new ForbiddenException(
        'A fresh authentication transaction is required',
      );
    await this.assertScope();
    if (this.tenant) return; // Auth admission never overrides an ordinary tenant.
    if (!value || value.length > 1024 || auxiliary.length > 1024)
      throw new ForbiddenException('Invalid authentication selector');
    await super.query(
      "SELECT set_config('app.auth_kind', $1, true), set_config('app.auth_value', $2, true), set_config('app.auth_aux', $3, true)",
      [kind, value, auxiliary],
    );
    this.authKind = kind;
    this.authValue = value;
    this.authAux = auxiliary;
  }

  override async commitTransaction(): Promise<void> {
    if (!this.isTransactionActive || this.streaming)
      throw new ForbiddenException('No committable database transaction');
    await this.assertScope();
    await this.broadcaster.broadcast('BeforeTransactionCommit');
    if (this.transactionDepth > 1) {
      await super.query(
        `RELEASE SAVEPOINT typeorm_${this.transactionDepth - 1}`,
      );
      this.transactionDepth--;
    } else {
      await super.query('COMMIT');
      this.clearTransaction();
    }
    await this.broadcaster.broadcast('AfterTransactionCommit');
  }

  override async rollbackTransaction(): Promise<void> {
    if (!this.isTransactionActive)
      throw new ForbiddenException('No active database transaction');
    await this.broadcaster.broadcast('BeforeTransactionRollback');
    if (this.transactionDepth > 1) {
      await super.query(
        `ROLLBACK TO SAVEPOINT typeorm_${this.transactionDepth - 1}`,
      );
      this.transactionDepth--;
    } else {
      await super.query('ROLLBACK');
      this.clearTransaction();
    }
    await this.broadcaster.broadcast('AfterTransactionRollback');
  }

  private clearTransaction(): void {
    this.isTransactionActive = false;
    this.transactionDepth = 0;
    this.tenant = this.authKind = this.authValue = this.authAux = '';
  }

  override query<T = unknown>(
    sql: string,
    parameters: unknown[] | undefined,
    structured: true,
  ): Promise<QueryResult<T>>;
  override query<T = unknown>(
    sql: string,
    parameters?: unknown[],
    structured?: false,
  ): Promise<T>;
  override async query(
    sql: string,
    parameters?: unknown[],
    structured = false,
  ): Promise<unknown> {
    const previous = this.pendingStatement;
    let finished!: () => void;
    this.pendingStatement = new Promise<void>((resolve) => {
      finished = resolve;
    });
    await previous;
    const automatic = !this.isTransactionActive;
    try {
      if (this.streaming)
        throw new ForbiddenException('A database stream is active');
      this.statementActive = true;
      if (automatic) await this.startTransaction();
      await this.assertScope();
      const result: unknown = await super.query(sql, parameters, structured);
      await this.assertScope();
      if (automatic) await this.commitTransaction();
      return result;
    } catch (error) {
      if (automatic && this.isTransactionActive)
        await this.rollbackTransaction();
      throw error;
    } finally {
      this.statementActive = false;
      finished();
    }
  }

  override async stream(
    sql: string,
    parameters?: unknown[],
    onEnd?: () => unknown,
    onError?: () => unknown,
  ): Promise<ReadStream> {
    if (this.statementActive || this.streaming)
      throw new ForbiddenException('A database statement is active');
    const automatic = !this.isTransactionActive;
    if (automatic) await this.startTransaction();
    await this.assertScope();
    try {
      const QueryStream = this.driver.loadStreamDependency() as new (
        query: string,
        parameters?: unknown[],
      ) => ReadStream &
        Submittable & { callback: (error?: Error | null) => void };
      const source = new QueryStream(sql, parameters);
      // pg's client timeout requires a callback even for a cursor query.
      source.callback = (error) => {
        if (error) source.destroy(error);
      };
      source.once('close', () => source.callback());
      const client = (await this.connect()) as PoolClient;
      this.driver.connection.logger.logQuery(sql, parameters, this);
      const output = new Transform({
        objectMode: true,
        transform: AsyncResource.bind(
          (
            chunk: unknown,
            _encoding: BufferEncoding,
            callback: TransformCallback,
          ) => {
            try {
              this.assertIdentity();
              callback(null, chunk);
            } catch (error) {
              callback(
                error instanceof Error
                  ? error
                  : new Error('Database scope expired'),
              );
            }
          },
        ),
      });
      this.streaming = output;
      let resolveCleanup!: () => void;
      let rejectCleanup!: (error: unknown) => void;
      this.streamCleanup = new Promise<void>((resolve, reject) => {
        resolveCleanup = resolve;
        rejectCleanup = reject;
      });
      let complete = false;
      const finish = AsyncResource.bind((success: boolean) => {
        if (complete) return;
        complete = true;
        this.streaming = undefined;
        const closed = source.closed
          ? Promise.resolve()
          : new Promise<void>((resolve) => source.once('close', resolve));
        source.destroy();
        void (async () => {
          await closed;
          if (automatic && this.isTransactionActive) {
            if (success) await this.commitTransaction();
            else await this.rollbackTransaction();
          }
        })().then(resolveCleanup, rejectCleanup);
      });
      void this.streamCleanup.then(
        () => {
          if (output.readableEnded) onEnd?.();
          else onError?.();
        },
        (error: unknown) => {
          output.destroy(
            error instanceof Error
              ? error
              : new Error('Database stream cleanup failed'),
          );
          onError?.();
        },
      );
      source.on('error', (error: Error) => output.destroy(error));
      output.once('end', () => finish(true));
      output.once('error', () => finish(false));
      output.once('close', () => finish(false));
      source.pipe(output);
      client.query(source);
      // TypeORM declares fs.ReadStream, but its PostgreSQL driver returns an object-mode Readable.
      return output as unknown as ReadStream;
    } catch (error) {
      if (automatic && this.isTransactionActive)
        await this.rollbackTransaction();
      throw error;
    }
  }

  override async release(): Promise<void> {
    await this.pendingStatement;
    if (this.streaming) this.streaming.destroy();
    try {
      await this.streamCleanup;
      while (this.isTransactionActive) await this.rollbackTransaction();
    } catch (error) {
      // A connection with uncertain cleanup must never return to the pool.
      this.releaseCallback?.(error);
      this.releaseCallback = undefined;
      throw error;
    } finally {
      await super.release();
    }
  }
}

import { DataSource, DataSourceOptions, QueryRunner } from 'typeorm';
import { PostgresDriver } from 'typeorm/driver/postgres/PostgresDriver';
import type { ITenantContextReader } from '../core/tenant/interfaces/tenant.interfaces';
import { C2_PROTECTED_TABLES } from './tenant-policy-tables';
import { TenantQueryRunner } from './tenant-query-runner';

export class TenantDataSource extends DataSource {
  constructor(
    options: DataSourceOptions,
    private readonly reader: ITenantContextReader,
  ) {
    super(options);
    if (options.type !== 'postgres')
      throw new Error('Tenant enforcement requires PostgreSQL');
  }

  override createQueryRunner(): QueryRunner {
    if (!(this.driver instanceof PostgresDriver))
      throw new Error('Expected PostgreSQL driver');
    const runner = new TenantQueryRunner(this.driver, this.reader);
    runner.manager = this.createEntityManager(runner);
    return runner;
  }

  override async initialize(): Promise<this> {
    await super.initialize();
    try {
      const rows: Array<{ safe: boolean }> = await this.query(`
        SELECT NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreaterole
          AND NOT r.rolcreatedb AND NOT r.rolreplication
          AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = r.oid)
          AND NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname IN ('public','zenith_rls') AND c.relowner = r.oid)
          AND NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','zenith_rls') AND p.proowner=r.oid)
          AND NOT EXISTS (SELECT 1 FROM pg_database d WHERE d.datname=current_database() AND d.datdba=r.oid)
          AND NOT has_schema_privilege(current_user, 'public', 'CREATE')
          AND NOT has_schema_privilege(current_user, 'zenith_rls', 'CREATE')
          AND NOT has_database_privilege(current_user, current_database(), 'CREATE')
          AND NOT has_database_privilege(current_user, current_database(), 'TEMP') AS safe
        FROM pg_roles r WHERE r.rolname = current_user`);
      if (rows.length !== 1 || rows[0].safe !== true)
        throw new Error(
          'Unsafe runtime database role; use a separate non-owner NOBYPASSRLS role',
        );
      const coverage: Array<{ complete: boolean }> = await this.query(
        `
        SELECT count(*) = $2 AND bool_and(c.relrowsecurity AND
          (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid) = 4 AND
          (SELECT count(DISTINCT p.polcmd) FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd IN ('r','a','w','d')) = 4) AS complete
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind='r' AND c.relname=ANY($1::text[])`,
        [[...C2_PROTECTED_TABLES], C2_PROTECTED_TABLES.length],
      );
      if (coverage.length !== 1 || coverage[0].complete !== true)
        throw new Error('C2 tenant policies are absent or incomplete');
      return this;
    } catch (error) {
      await this.destroy();
      throw error;
    }
  }
}

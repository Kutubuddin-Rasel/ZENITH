import { DataSource } from 'typeorm';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { TenantRlsSessionManager } from './tenant-rls-session.manager';

describe('TenantRlsSessionManager transaction boundary', () => {
  const tenant = '11111111-1111-1111-1111-111111111111';
  const source = new DataSource({ type: 'postgres' });
  const reader = {
    getTenantId: jest.fn<string | undefined, []>(() => tenant),
    isBypassEnabled: jest.fn(() => false),
    hasTenantContext: () => true,
  };
  const helper = new TenantRlsSessionManager(reader);
  const createRunner = () => {
    const runner = source.createQueryRunner();
    if (!(runner instanceof PostgresQueryRunner))
      throw new Error('Expected PostgreSQL');
    return runner;
  };

  beforeEach(() => {
    reader.getTenantId.mockReturnValue(tenant);
    reader.isBypassEnabled.mockReturnValue(false);
  });

  it('rejects a pooled manager before issuing SQL', async () => {
    const query = jest.spyOn(source.manager, 'query');
    try {
      await expect(helper.setDbSession(source.manager)).rejects.toThrow(
        'matching active transaction',
      );
      expect(query).not.toHaveBeenCalled();
    } finally {
      query.mockRestore();
    }
  });

  it.each([undefined, '', 'not-a-uuid'])(
    'rejects invalid scope %s in an active transaction',
    async (identity) => {
      reader.getTenantId.mockReturnValue(identity);
      const runner = createRunner();
      runner.isTransactionActive = true;
      const query = jest.spyOn(runner, 'query').mockResolvedValue([]);
      await expect(helper.setDbSession(runner.manager)).rejects.toThrow(
        'valid tenant transaction',
      );
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('rejects bypass and a replaced manager', async () => {
    const runner = createRunner();
    runner.isTransactionActive = true;
    reader.isBypassEnabled.mockReturnValue(true);
    await expect(helper.setDbSession(runner.manager)).rejects.toThrow(
      'valid tenant transaction',
    );
    reader.isBypassEnabled.mockReturnValue(false);
    const manager = runner.manager;
    runner.manager = source.manager;
    await expect(helper.setDbSession(manager)).rejects.toThrow(
      'matching active transaction',
    );
  });

  it('uses bound parameters and transaction-local scope on the matching runner', async () => {
    const runner = createRunner();
    runner.isTransactionActive = true;
    const query = jest.spyOn(runner, 'query').mockResolvedValue([]);
    await helper.setDbSession(runner.manager);
    expect(query).toHaveBeenCalledWith(
      "SELECT set_config('app.current_tenant', $1, true), set_config('app.scope_xid', pg_current_xact_id()::text, true)",
      [tenant],
    );
    await helper.resetDbSession(runner.manager);
    expect(query).toHaveBeenLastCalledWith(
      "SELECT set_config('app.current_tenant', '', true), set_config('app.scope_xid', '', true)",
    );
  });
});

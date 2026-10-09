import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  fixtureUrl,
  requirePostgres,
  requireRedis,
} from '../harness/dependencies';

const cases = [
  'C1P-01 foreign cascade cannot mutate or reparent a child',
  'C1P-02 same-tenant cascade update remains available',
  'C1P-03 contradictory scalar and relation parents reject',
  'C1P-04 virtual foreign-key ownership supports save read and update',
  'C1P-05 virtual foreign-key insert refuses foreign user',
  'C1P-06 scalar owner without ORM relation remains scoped',
  'C1P-07 multi-entity scoped transaction rolls back all writes',
  'C1P-08 multi-entity scope rejects foreign parent and raw metadata',
  'C1P-09 polymorphic revision follows current persisted target',
  'C1P-10 unknown revision type never uses snapshot ownership',
  'C1P-11 grouped predicates preserve same-tenant positives',
  'C1P-12 raw scalar subselect cannot disclose foreign data',
  'C1P-13 grouped callback cannot inspect raw descriptors',
  'C1P-14 builder prototype cannot inject connection access',
  'C1P-15 selection maps are available but foreign find scope rejects',
  'C1P-16 dynamic mutation SQL callbacks reject before execution',
  'C1P-17 shared system role reference remains readable and immutable',
  'C1P-18 target owner lock serializes a competing ownership change',
  'C1P-19 database cascades preserve foreign directly-owned children',
  'C1P-20 same-tenant database cascade deletion remains available',
  'C1P-21 fresh registration bootstrap commits and rolls back atomically',
  'C1P-22 document retrieval uses persisted project before provider and SQL',
  'C1P-23 gamification cache counter and leaderboard retain current owners',
  'C1P-24 foreign custom role cannot be assigned through a scalar key',
  'C1P-25 transaction-bound command creates only owned boards and columns',
  'C1P-26 administrator classification grants no 2FA population authority',
  'C1P-27 job tenant IDs and administrator context grant no system authority',
  'C1P-28 credential rotation follows current owner and preserves CAS',
  'C1P-29 warm report caches require current persisted project ownership',
  'C1P-30 enterprise session reads and counts follow current tenant',
  'C1P-31 enterprise session inserts and bulk mutations reject foreign owners',
  'C1P-32 enterprise session ownership follows the persisted user',
] as const;
describe('C1 persisted ownership and capability closure', () => {
  let directory: string;
  let records: Array<{
    name: string;
    securityResult: string;
    error?: { code?: string };
  }>;
  beforeAll(async () => {
    fixtureUrl('TEST_DATABASE_URL');
    await requirePostgres();
    await requireRedis();
    directory = mkdtempSync(
      join(process.env.ZENITH_EVIDENCE_DIR || tmpdir(), 'c1-boundaries-'),
    );
    const child = spawnSync(
      process.execPath,
      ['test/harness/tenant-boundaries.cjs'],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ZENITH_EVIDENCE_DIR: directory,
          ZENITH_PERSISTENCE_SELECTION: '1',
        },
        encoding: 'utf8',
        timeout: 60000,
      },
    );
    if (child.error || child.status !== 0)
      throw new Error(
        `Tenant probes failed: ${child.error?.message || child.stderr || child.stdout}`,
      );
    const result = JSON.parse(
      readFileSync(join(directory, 'CHARACTERIZATION.json'), 'utf8'),
    ) as {
      role: string;
      executed: number;
      securityFail: number;
      records: typeof records;
    };
    expect(result.role).toBe('zenith_c2_app');
    expect(result.executed).toBe(45 + cases.length);
    expect(result.securityFail).toBe(0);
    records = result.records;
  }, 70000);
  afterAll(() => {
    if (directory && !process.env.ZENITH_EVIDENCE_DIR)
      rmSync(directory, { recursive: true });
  });
  it.each(cases)('%s', (name) => {
    const record = records.find((row) => row.name === name);
    expect(record).toBeDefined();
    expect(record?.securityResult).toBe('PASS');
    expect(record?.error?.code).not.toBe('42703');
  });
});

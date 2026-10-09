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
  'D19-01 mutation and held acceptance commit atomically',
  'D19-02 rollback preserves mutation and removes acceptance',
  'D19-03 actual audit INSERT refusal prevents mutation',
  'D19-04 committed read acceptance precedes protected release',
  'D19-05 failed read acceptance releases no protected result',
  'D19-06 offline PostgreSQL audit authority denies',
  'D19-07 stable replay reconciles without repeating a mutation',
  'D19-08 operation identity rejects different input or actor',
  'D19-09 concurrent duplicates use distinct PostgreSQL connections',
  'D19-10 concurrent conflicting operation identity rejects the loser',
  'D19-11 detached context revocation invalidates retained capability',
  'D19-12 actor scope reason and lifetime are mandatory',
  'D19-13 retention cleanup preserves held and foreign records',
  'D19-14 read replay revalidates present persisted ownership',
  'D19-15 lost COMMIT acknowledgement reconciles authoritative state',
  'D19-16 overlapping audit outages commit neither tenant mutation',
] as const;
describe('C1 durable PostgreSQL required-audit contract', () => {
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
          ZENITH_AUDIT_SELECTION: '1',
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
    expect(result.role).toBe('zenith_c1_app');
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

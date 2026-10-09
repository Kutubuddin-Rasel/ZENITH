import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { requirePostgres } from '../harness/dependencies';

const cases = [
  'runtime role separation',
  'missing tenant gets explicit empty local identity',
  'malformed trusted identity refuses before protected SQL',
  'A and B use their trusted scope',
  'nested transaction stays on the outer backend and identity',
  'parallel ORM statements on one runner serialize without scope loss',
  'foreign GUC replacement is rejected in its statement',
  'CLS replacement and expiry refuse',
  'commit clears pool identity',
  'rollback clears pool identity',
  'exception clears pool identity',
  'overlapping scopes use separate physical connections',
  'setDbSession requires the actual active manager',
  'stream completion and early close release scoped transactions',
  'migration owner cannot initialize runtime source',
] as const;

describe('C2 transaction identity and real pool isolation', () => {
  let directory: string;
  let records: Array<{ name: string; passed: boolean }>;
  beforeAll(async () => {
    await requirePostgres();
    directory = mkdtempSync(
      join(process.env.ZENITH_EVIDENCE_DIR || tmpdir(), 'c2-pool-'),
    );
    const child = spawnSync(
      process.execPath,
      ['test/harness/tenant-rls.cjs', 'TRANSACTION_SCOPE.json'],
      {
        cwd: process.cwd(),
        env: { ...process.env, ZENITH_EVIDENCE_DIR: directory },
        encoding: 'utf8',
        timeout: 60000,
      },
    );
    if (child.error || child.status !== 0)
      throw new Error(
        `C2 pool probes failed: ${child.error?.message || child.stderr || child.stdout}`,
      );
    const result = JSON.parse(
      readFileSync(join(directory, 'TRANSACTION_SCOPE.json'), 'utf8'),
    ) as { records: typeof records };
    records = result.records;
    expect(records).toHaveLength(cases.length);
  }, 70000);
  afterAll(() => {
    if (directory && !process.env.ZENITH_EVIDENCE_DIR)
      rmSync(directory, { recursive: true });
  });
  it.each(cases)('%s', (name) => {
    const result = records.find((record) => record.name === name);
    expect(result).toBeDefined();
    expect(result?.passed).toBe(true);
  });
});

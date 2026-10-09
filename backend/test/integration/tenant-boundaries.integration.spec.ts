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
  'R01 missing context wrapper',
  'R02 explicit foreign filter overwritten',
  'R03 foreign project ID common adapter',
  'R04 where replaces wrapper predicate',
  'R05 orWhere escapes wrapper predicate',
  'R06 foreign joined comments',
  'R07 count replacement',
  'R08 pagination common adapter',
  'R09 indirect comment keyset',
  'R10 raw builder parameter replacement clone',
  'R11 unsafe manager raw SQL',
  'R12 same-tenant wrapper and collaborator positive',
  'R13 safe composed andWhere foreign denied',
  'R14 common foreign organization argument',
  'R15 analytics raw SQL foreign denied',
  'R16 analytics missing context denies',
  'R17 analytics same tenant positive',
  'R18 reports indirect ownership invalid column',
  'R19 indirect attachment read foreign',
  'R20 current system global project scheduling',
  'R21 audit stats where replaces tenant',
  'W01 insert indirect foreign parent',
  'W02 partial foreign ID save wrapper',
  'W03 foreign ID delete common adapter',
  'W04 bulk update raw wrapper builder',
  'W05 bulk delete raw wrapper builder',
  'W06 missing context foreign save',
  'W07 indirect existing comment mutation',
  'W08 same tenant authorized write',
  'W09 real denial rolls back preceding write',
  'W10 full foreign remove wrapper denied',
  'W11 soft-delete factory foreign ID',
  'W12 indirect attachment mutation',
  'W13 foreign comment delete actual adapter',
  'W14 bulk indirect delete unsafe manager',
  'C01 overlap independent tenant transactions 0',
  'C01 overlap independent tenant transactions 1',
  'C01 overlap independent tenant transactions 2',
  'C02 nested new context restore and throw cleanup',
  'C03 nested bypass loses outer privilege',
  'C04 detached async inherits privileged context',
  'C05 context outside request clean',
  'C06 bypass throw without interceptor finally',
  'A01 bound writer real Redis admission',
  'A02 real Redis write refusal swallowed; bypass still enabled',
] as const;
describe('C1 original tenant and supplementary-audit regressions', () => {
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
        env: { ...process.env, ZENITH_EVIDENCE_DIR: directory },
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
    expect(result.executed).toBe(cases.length);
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

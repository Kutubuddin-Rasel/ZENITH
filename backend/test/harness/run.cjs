const { spawnSync } = require('node:child_process');
const {
  readdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} = require('node:fs');
const { join, relative, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const suites = require('../suites.json');
const root = resolve(__dirname, '../..');
const jest = join(root, 'node_modules/jest/bin/jest.js');

function files(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${dir}/${entry.name}`;
      return entry.isDirectory() ? files(path) : [path];
    },
  );
}
function discover(group) {
  const config =
    group === 'unit' ? [] : ['--config', `test/jest-${group}.json`];
  const result = spawnSync(
    process.execPath,
    [jest, ...config, '--listTests', '--json', '--runInBand'],
    { cwd: root, encoding: 'utf8' },
  );
  if (result.status !== 0)
    throw new Error(`Discovery failed: ${group}\n${result.stderr}`);
  const actual = JSON.parse(result.stdout)
    .map((path) => relative(root, path))
    .sort();
  const expected = (
    group === 'unit'
      ? files('src').filter((p) => p.endsWith('.spec.ts'))
      : suites[group]
  )
    .slice()
    .sort();
  if (!actual.length || JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${group} required suites missing/excluded or unowned: expected ${JSON.stringify(expected)}, discovered ${JSON.stringify(actual)}`,
    );
  }
  return { config, actual };
}
function main() {
  const [mode, group, ...args] = process.argv.slice(2);
  const groups = ['unit', 'composition', 'integration', 'e2e'];
  if (
    !['discover', 'run'].includes(mode) ||
    !((group === 'all' && mode === 'discover') || groups.includes(group))
  )
    throw new Error('Use discover all|<group> or run <group> [Jest arguments]');
  if (
    args.some(
      (a) =>
        /passWithNoTests|forceExit|testPathIgnorePatterns|testMatch|testRegex/.test(
          a,
        ) ||
        /^--(?:config|projects|selectProjects|testEnvironment|setupFiles(?:AfterEnv)?|globalSetup|globalTeardown|injectGlobals)(?:=|$)/.test(
          a,
        ),
    )
  )
    throw new Error('Required jobs do not accept discovery/exit bypasses');
  const all = groups.flatMap((name) => discover(name).actual);
  if (new Set(all).size !== all.length)
    throw new Error('Duplicate suite ownership');
  const testFiles = files('test').filter((p) =>
    /\.(?:e2e-spec|e2e\.spec|integration\.spec|spec)\.ts$/.test(p),
  );
  if (testFiles.some((p) => !all.includes(p)))
    throw new Error('Test file has no manifest owner');
  if (mode === 'discover') {
    for (const name of group === 'all' ? groups : [group])
      console.log(
        JSON.stringify({ group: name, suites: discover(name).actual }),
      );
    return;
  }
  const { config, actual } = discover(group);
  const pathsIndex = args.indexOf('--runTestsByPath');
  const selected =
    pathsIndex < 0
      ? actual
      : args.slice(pathsIndex + 1).filter((a) => !a.startsWith('--'));
  if (
    !selected.length ||
    new Set(selected).size !== selected.length ||
    selected.some((p) => !actual.includes(p))
  )
    throw new Error(
      'Affected selection must name distinct owned suite paths; put paths last',
    );
  const executionDir = mkdtempSync(join(tmpdir(), 'zenith-test-execution-'));
  const cleanup = () => rmSync(executionDir, { recursive: true, force: true });
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      cleanup();
      process.exitCode = 1;
    });
  console.log(
    JSON.stringify({ group, discovered: actual.length, executionDir }),
  );
  const outputArg = args.find((a) => a.startsWith('--outputFile='));
  const outputIndex = args.indexOf('--outputFile');
  const outputFile = outputArg
    ? outputArg.slice('--outputFile='.length)
    : outputIndex >= 0
      ? args[outputIndex + 1]
      : join(executionDir, 'jest.json');
  const executionArgs = args.filter(
    (a, i) =>
      !a.startsWith('--outputFile=') &&
      a !== '--outputFile' &&
      (outputIndex < 0 || i !== outputIndex + 1),
  );
  try {
    const result = spawnSync(
      process.execPath,
      [
        jest,
        ...config,
        ...executionArgs,
        '--json',
        `--outputFile=${outputFile}`,
      ],
      {
        cwd: root,
        stdio: 'inherit',
        env: { ...process.env, ZENITH_TEST_EXECUTION_DIR: executionDir },
      },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
    if (group !== 'unit') {
      const bodies = readdirSync(executionDir)
        .filter((p) => p !== 'jest.json')
        .map((p) => JSON.parse(readFileSync(join(executionDir, p), 'utf8')));
      const summary = {
        group,
        discovered: actual.length,
        selected,
        started: bodies.length,
        executedBodies: bodies.reduce((n, suite) => n + suite.bodies.length, 0),
        suites: bodies,
      };
      writeFileSync(
        `${outputFile}.execution.json`,
        JSON.stringify(summary, null, 2),
      );
      console.log(JSON.stringify(summary));
      if (result.status === 0) {
        const results = JSON.parse(readFileSync(outputFile, 'utf8'));
        if (
          !summary.executedBodies ||
          summary.started !== selected.length ||
          bodies.some(
            (suite) => !selected.includes(relative(root, suite.path)),
          ) ||
          bodies.some((suite) => !suite.bodies.length) ||
          !results.numTotalTests ||
          results.numPendingTests ||
          results.numTodoTests
        )
          throw new Error(
            'Required job did not execute every owned suite/assertion (zero, excluded, or skipped)',
          );
      }
    }
  } finally {
    // Explicit output files survive; per-run counters and default output are owned scratch.
    cleanup();
  }
}
try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

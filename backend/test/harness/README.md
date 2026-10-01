# Required backend test gates

Use Node 22/npm 10+. `npm run test:discovery` compares actual Jest selection
with `test/suites.json`. Source `.spec.ts` files belong to UNIT; every executable
suite in `test/` has one named owner. The two historical non-executable files
remain explicitly classified in the manifest.

- `npm test -- --runInBand`: source/unit tests, including registered DI checks.
- `npm run test:composition -- --runInBand`: synthetic controller/service
  composition; does not certify database isolation or provider transport.
- `npm run test:integration -- --runInBand`: real PostgreSQL tenant-repository tests.
- `npm run test:e2e -- --runInBand`: actual AppModule/global admission and HTTP stack.
- `npm run test:fixtures -- all`: disposable PostgreSQL 17/pgvector and Redis,
  discovery/composition, unchanged `migration:run`, then INT and E2E. Migration
  failure stops dependent execution with nonzero status; P0-E1 owns repair.
- `npm run test:fixtures -- --dependencies-only`: availability probe only.

Required non-unit jobs count bodies after successful setup, require assertions,
and reject empty/skipped/partially selected jobs. They never use `forceExit`.
Pass `--outputFile=/absolute/path/result.json` to preserve Jest JSON and the
adjacent `.execution.json` body count; otherwise owned temporary output is removed.

The fixture launcher copies source/config only into owned scratch; it never loads
`backend/.env`. Application E2E rejects an ambient `.env`. Direct INT/E2E commands
require explicit loopback `TEST_DATABASE_URL` (database prefix `zenith_test_`) and,
for whole-app E2E, `TEST_REDIS_URL`. Do not supply shared development credentials.
The launcher supplies only synthetic values and dynamic loopback ports. Set
`ZENITH_EVIDENCE_DIR` to preserve fixture job JSON in a unique project subdirectory
outside temporary workspace; repeated fixture runs do not overwrite earlier JSON.
Containers/network/tmpfs are unique to the run and removed in `finally`, including
handled SIGINT/SIGTERM. Do not use this fixture as staging/production/RLS proof.

E2E retains real guards, interceptors, filters, validation and repositories. Only
the real DataSource configuration is replaced to enforce migration-owned schema
(`synchronize`, `migrationsRun`, `dropSchema` all false) and discover current real
entities. HTTP controls are shared with `main.ts`; TLS/listening, Swagger, Pino
and the WS Redis adapter remain production process concerns. Credentials come
from actual password login; fixture identities are real database rows.

Current P0-A3 evidence records fresh migration failure (`issues` absent), so
DB-backed bodies/application lifecycle and remote CI remain BLOCKED. Do not
substitute schema, fake users/guards or skipped tests to make those jobs green.

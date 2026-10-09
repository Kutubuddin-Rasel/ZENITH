# Database schema lifecycle

## D-18: development history

The owner confirms development only, with no past or current users. Inspection of
the repository, release tags, deployment examples, Compose conventions, audit
and A3 evidence identified no authoritative applied schema or supported deployed
estate. Persistent-volume declarations do not prove migration application. No
unknown/shared database or owner credentials were accessed.

The current disposition is: **no supported deployed schema estate identified;
the original chain was unapplied development history and is replaced before
first deployment**. Reopen this decision if an authoritative ledger or snapshot
is supplied. There is no supported legacy upgrade matrix to invent.

The original 14 migrations have no core-schema predecessor. The first alters
`issues` before it exists. Full migration/entity inventories and the SQL drift
matrix are retained in the P0-E1 evidence directory referenced by the roadmap.

## Configuration and ownership

API and worker startup always use `synchronize: false`, `migrationsRun: false`,
`dropSchema: false` and `installExtensions: false`. A single explicit migration job owns schema changes
before replicas start; startup does not repair or initialize the schema.

`DB_SYNCHRONIZE`, `DATABASE_SYNCHRONIZE` and `DATABASE_MIGRATIONS_RUN` may be
unset or false; enabling them is rejected. Database booleans accept only boolean
values or the exact strings `true` and `false`. `1`, `0`, empty and malformed
values are rejected without echoing their contents. Numeric database settings
accept non-negative integers; ports must be 1–65535 and pool maximum positive.
Existing defaults remain unchanged.

The runtime factory is pure. Only the explicit migration CLI entry loads `.env`.
The CLI loads `backend/.env` with existing process environment taking precedence.
It requires all five `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`,
`DATABASE_PASS`, `DATABASE_NAME` values, rejecting missing or whitespace-only
fields before connection without echoing their contents. It composes the shared
factory's options with replication removed before DataSource construction:
migrations use one explicit target, never master/slave overrides or ambient
`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` fallback. Those ambient
variables are not deleted. Runtime queries currently use the primary pool so policy checks and protected statements share one connection. Replica/pooler behavior is not locally qualified. Shared
numeric/boolean validation remains active, including rejection of malformed
replication port settings even though the CLI never opens replica pools.
Run/show/revert/generate all use this entry; migration:create is file-only.
Always review the explicit database before running outside disposable fixtures.

Source execution loads only source entities/migrations; compiled execution loads
only compiled entities/migrations. Both use the same factory and full application
entity discovery. Discovery does not depend on AppModule initialization.

## Baseline and supported states

`PreDeploymentBaseline1791072000000` is one frozen SQL baseline. Supported states
are an empty database, the E1 baseline-applied database, and the C2 policy-applied database. C2 adds a forward policy migration without transforming existing tenant rows. There is no fictional legacy upgrade. The complete
14-file disposition, evidence and rationale are in
[the E1 design record](plans/2026-10-04-e1-schema-lifecycle.md).

The baseline creates extensions/enums/tables, then indexes/FKs and justified
DB-only objects. Intentional differences from entity metadata are:

- A compatible union of session-policy and notification-preference columns and
  defaults in `user_security_settings`; identical column/one-to-one unique keys
  elsewhere are folded once, retaining the first metadata constraint name.
- One issue `"searchVector"` column, matching entity and semantic SQL. Global
  search's stale column references are aligned. A weighted English BEFORE
  INSERT/UPDATE trigger and GIN index maintain it.
- Existing executable issue vector SQL justifies DB-only
  `embedding_vector vector(1536)` and HNSW cosine index. Document segments remain
  `double precision[]`; final document vector/type/dimension/index/retrieval and
  ingestion/publication alignment belong to P5-03. E1 does not certify RAG.
- Retained project/lexorank, organization slug, partial Stripe, user organization,
  and partial notification-snooze indexes; membership role FK uses SET NULL.
- Exactly 14 project relations use RESTRICT, listed in the design record and
  individually tested. The public contract requires soft deletion and purge
  deletes these children first. Other FKs retain their entity semantics.
- Explicit `uuid-ossp` and `vector` creation; unavailable extensions fail.
  No historical destructive RAG transformation, invalid RLS policy or fabricated
  tenant column is installed. C2 owns actual tenant enforcement.

The shared migration transaction mode is explicitly `all`. All baseline DDL is
transactional, including extension/index creation; no concurrent-index DDL is
used. Startup does not create extensions. Current project command hard removal
still contradicts its soft-delete contract. Global search's existing joined
pagination/rank alias failure also remains later-owner debt; E1 certifies its
column/trigger SQL, not the whole search feature.

## Fresh install and certification

Use owned disposable PostgreSQL 17 with pgvector available, synthetic credentials
and an empty database. E1 used Docker tmpfs storage and loopback dynamic ports.
Redis is an A3 whole-app E2E dependency, not a migration dependency. From
`backend/`, use the supported Node/npm versions and clean lockfile install, and
set the five explicit target fields without logging credentials:

```sh
npm run migration:show  # baseline and C2 pending on an empty database
npm run migration:run   # both migrations applied atomically, exit 0
npm run migration:show  # both applied
```

The official CLI creates the ledger. Never manually precreate application schema,
invoke synchronization, ignore extension failures or fabricate ledger entries.
Do not apply the baseline over an unexplained existing schema.

The reusable real-PostgreSQL check requires `TEST_DATABASE_URL` to name the same
owned fixture as the explicit target and an existing new evidence directory.
The shared harness rejects missing schema and remote/non-test fixture targets:

```sh
ZENITH_EVIDENCE_DIR=/absolute/new/evidence-directory \
  node -r ts-node/register -r tsconfig-paths/register \
  test/harness/schema-lifecycle.cjs
```

Its two tests compare catalog identities/types/defaults/keys, shared-table union,
extensions/functions/triggers, retained indexes and ledger; exercise linked rows,
both shared repositories, insert/update search SQL, all 14 isolated RESTRICT
deletes and role SET NULL. They never synchronize. Snapshot without seeding:

```sh
E1_SNAPSHOT_LABEL=before-noop \
ZENITH_EVIDENCE_DIR=/absolute/new/evidence-directory \
  node -r ts-node/register -r tsconfig-paths/register \
  test/harness/schema-lifecycle.cjs --inventory-only
```

Snapshots contain full catalog and synthetic row inventories plus schema SHA-256.
PostgreSQL dump/restore can distribute varchar-array/text casts across CHECK
literal elements. CHECK definitions are canonically reparsed twice through
PostgreSQL using session-local temporary tables with identical column types; raw
definitions are separately retained. No regex removes constraints or casts.
All other definitions stay exact. Compare `schema`, `fingerprint`, `data` and
`sequenceState` for no-op/restore. Sequence definitions are fingerprinted; current
sequence values are recorded separately and preserved by pg_dump.

## Failure and recovery runbook

Installation errors propagate and roll back the all-migrations transaction.
TypeORM can create its empty ledger table before that transaction; zero ledger
rows do not mean installation success. Inspect exit, ledger and catalog, correct
the unapplied migration in an owned fixture, then rerun the official CLI. The
controlled E1 failure after DDL proved rollback of application objects/extensions
and zero false ledger rows; corrected rerun matched clean installation.

Baseline `down()` refuses before destructive DDL. Official revert fails nonzero
and preserves schema/data/ledger. Applied-state recovery uses a reviewed forward
repair or a tested backup restored into a **new** empty database:

```sh
pg_dump --format=custom --dbname="$SOURCE_FIXTURE_URL" \
  --file=synthetic.dump
pg_restore --exit-on-error \
  --dbname="$NEW_RESTORE_FIXTURE_URL" synthetic.dump
```

The disposable rehearsal restored rows, IDs, relationships, ledger and schema;
canonical fingerprints matched. Before switching to a restored database, check
catalog, ledger, relationships and application admission. Synthetic evidence does
not certify production backup operations. Dispose only owned fixtures and retain
evidence. P0-E1 requires a separate independent candidate review before merge or
VERIFIED status.

## C2 role and policy lifecycle

C2 installs `TenantRowLevelSecurity1791504000000` through the same explicit owner CLI and `all` transaction mode. E1's baseline remains unchanged. The 84-table catalog has 79 protected/mixed tables with four command policies each, four explicitly shared application tables, and the read-only runtime migration ledger. The migration adds only missing fixed reference roles, permissions/junctions and templates, preserving existing catalog and tenant rows. Applied C2 `down()` refuses; use a reviewed forward repair or restore to a new database.

API/worker configuration requires `DATABASE_RUNTIME_USER` and `DATABASE_RUNTIME_PASS`; neither falls back to `DATABASE_USER`/`DATABASE_PASS`. The latter identify the separate migration owner. Runtime initialization rejects unsafe role attributes, memberships, application object/database ownership, CREATE/TEMP privileges, and absent/incomplete protected-table policies. Configure role grants explicitly after migration, before starting ordinary connections. The executable synthetic contract is `backend/test/harness/tenant-role.cjs`: schema USAGE, application DML, SELECT only on permissions and ledger, no sequence privilege, and EXECUTE on exactly the sixteen private helpers. No runtime schema CREATE, TRUNCATE, policy DDL or administrative role membership.

The runtime role is non-owner/NOSUPERUSER/NOBYPASSRLS/NOINHERIT. The schema owner is separate NOSUPERUSER/NOBYPASSRLS after extension setup. Fresh local E1 fixtures temporarily grant extension installation authority to the schema owner for pgvector; that bootstrap is not ordinary API authority. Production extension installation and grants need their own reviewed deployment runbook.

Seventy protected tables FORCE RLS. Nine tables use NO FORCE because twelve narrowly constrained SECURITY DEFINER functions must inspect current parent/auth relationships without recursive policy evaluation: users, api_keys, attachments, project_templates, roles, issues, workflows, releases, ip_access_rules. The owner can bypass its own nine tables, so its credentials must remain outside runtime. Helpers have fixed `pg_catalog` search_path, qualified tables, no PUBLIC EXECUTE, no arbitrary SQL, and exact row/parent selectors; the shared-template helper permits only a +1 usage counter on an existing fixed template. The ordinary non-owner runtime is enforced on all 79 tables regardless of FORCE.

Every runtime statement uses a transaction on its actual QueryRunner connection with parameterized `set_config(..., true)` for trusted CLS tenant and transaction ID. Explicit/nested transactions retain identity; automatic queries create/commit their own boundary. Checks before and after statements reject changed/expired trusted identity and changed tenant/auth settings. Streams retain transaction ownership until consumption/close and release rolls back incomplete work. Pre-tenant authentication uses named exact selectors and fresh registration IDs, never an unrestricted auth role or an override of a bound tenant.

Custom PostgreSQL GUCs are not unforgeable identity. The actual arbitrary-SQL/shared-role experiment can set tenant B and read B. C2 protects ordinary trusted application operations against omitted/replaced SQL tenant predicates and detects a setting replacement in a legitimate request. It does not protect against arbitrary SQL injection or stolen shared DB credentials. C1 authorization and ownership checks remain mandatory.

Backup/restore must preserve object ownership, helper ownership and ACLs, or recreate and independently verify the exact approved topology before use. The example above therefore preserves owners and grants; destination roles must exist. C2's local rehearsal uses fixture-only backup authority, restores to a new database, verifies 289 rows, 316 policies, sixteen functions and sequence/ledger equality, then executes all 79 A/B visibility checks as the app role. PostgreSQL normalizes two existing CHECK array casts; permitted status/severity sets and invalid-value refusal are separately tested. Managed poolers, TLS, failover, deployment credentials, remote CI and production recovery are not certified here.

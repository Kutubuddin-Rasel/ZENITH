# Database schema lifecycle

## D-18: development history

The owner confirms development only, with no past or current users. Inspection of
the repository, release tags, deployment examples, Compose conventions, audit
and A3 evidence identified no authoritative applied schema or supported deployed
estate. Persistent-volume declarations do not prove migration application. No
unknown/shared database or owner credentials were accessed.

The current disposition is: **no supported deployed schema estate identified;
the existing chain is unapplied development history and may be corrected before
first deployment**. Reopen this decision if an authoritative ledger or snapshot
is supplied. There is no supported legacy upgrade matrix to invent.

The original 14 migrations have no core-schema predecessor. The first alters
`issues` before it exists. Full migration/entity inventories and the SQL drift
matrix are retained in the P0-E1 evidence directory referenced by the roadmap.

## Configuration and ownership

API and worker startup always use `synchronize: false`, `migrationsRun: false`
and `dropSchema: false`. A single explicit migration job owns schema changes
before replicas start; startup does not repair or initialize the schema.

`DB_SYNCHRONIZE`, `DATABASE_SYNCHRONIZE` and `DATABASE_MIGRATIONS_RUN` may be
unset or false; enabling them is rejected. Database booleans accept only boolean
values or the exact strings `true` and `false`. `1`, `0`, empty and malformed
values are rejected without echoing their contents. Numeric database settings
accept non-negative integers; ports must be 1–65535 and pool maximum positive.
Existing defaults remain unchanged.

The runtime factory is pure. Only the explicit migration CLI entry loads `.env`.
That CLI requires all five `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`,
`DATABASE_PASS`, `DATABASE_NAME` values, with no implicit local target. Always
review the selected database before running it outside disposable fixtures.

Source execution loads only source entities/migrations; compiled execution loads
only compiled entities/migrations. Both use the same factory and full application
entity discovery. Discovery does not depend on AppModule initialization.

## Baseline design and pending boundary

After the full inventory, the proposed strategy is an explicit reviewed baseline
plus meaningful additive/seed steps, replacing only unapplied development SQL.
Create extensions/types, then all tables, then foreign keys, indexes and other
database-only objects. Preserve compatible projections onto the shared
`user_security_settings` table. Never manufacture a ledger or use synchronization.

Migration editing remains stopped pending the RAG representation decision:
`document_segments.embedding` is a float array in the entity, while retrieval
uses pgvector operators and the historical conversion is commented out. E1 does
not choose a new vector product contract. Historical RAG `TRUNCATE CASCADE` is
unsafe and must not enter a corrected baseline.

Other drift requiring explicit treatment: retain the existing protective project
RESTRICT intent (the public contract forbids hard deletion); retain both issue
search column names used by current callers; preserve valid existing RLS intent
without inventing organization columns or join policies for API keys/webhooks.
Final RLS and missing-tenant behavior belong to C2. No schema-equivalence or
RAG/runtime certification is claimed at this preparation stage.

Fresh migration, show, no-op, schema inventory, data preservation and injected
failure/retry must execute on the A3 disposable PostgreSQL 17/Redis topology.
No down migration is credited as lossless recovery without demonstration.

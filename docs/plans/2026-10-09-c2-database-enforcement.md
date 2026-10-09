# P0-C2 database enforcement design — 2026-10-09

Owner authority is the exact C2 handoff recorded in OWNER_HANDOFF.txt. Integrated main and this branch begin at f22ce00a76395ae73bbd93a046aa2b70371af656. C1 remains DONE/BLOCKED, independently accepted. No deployment, push, SYSTEM restoration, C3/C4 or D1/D2 changes are authorized.

## Chosen connection boundary

Use a runtime-only PostgreSQL DataSource/QueryRunner adapter. It acquires one actual TypeORM pool connection, begins a transaction, validates the trusted CLS identity, installs parameterized transaction-local app.current_tenant and an additional transaction-ID binding, then executes on that runner. An ordinary ORM/raw query gets this boundary automatically; explicit/nested transactions retain the same identity. Validate live scope before each statement. Reject replacement, expired context, bypass and manager/runner mismatch. Roll back failures and active transactions before release. Streaming retains the connection until completion/error/early close.

Alternatives: wrapping every repository/raw caller separately leaves an omission hazard; changing the shared TypeORM prototype creates process-wide mutable behavior. A dedicated runtime subclass keeps the official migration DataSource unchanged and covers ORM and raw consumers at the common physical-connection boundary. No new dependency or business-layer abstraction is needed.

Runtime credentials are explicitly DATABASE_RUNTIME_USER/PASS, required even locally. CLI credentials remain DATABASE_USER/PASS. Runtime initialization rejects superuser/BYPASSRLS, object ownership, role memberships and schema CREATE. Local runtime queries use the primary pool. Replication/TLS/pooler/failover are not certified by local C2.

## Database ownership and exceptions

The frozen actual catalog has 84 physical tables: 79 tenant-protected or mixed, four shared catalog/aggregate tables, one migration ledger. Policies require a valid transaction identity, current persisted ownership for SELECT/UPDATE/DELETE, and proposed ownership for INSERT/UPDATE. Optional parent paths must agree; junctions require every owning parent. The existing E1 migration remains byte-for-byte unchanged. A new static forward migration installs policies/supporting objects; no synchronize or data rewrite.

Narrow pre-tenant auth transactions use named selectors (unique email, user ID, session ID/token hash, verification token, API-key prefix, verified heartbeat target, fresh registration identities). They expose only the selected auth rows needed by existing callers, and never override a bound tenant. They do not make other tenant children visible simply because one auth parent is visible. Registration provisions fresh server-generated user/workspace/progress identities atomically. No unrestricted auth role.

Fixed global reference bootstrap must remain separate from ordinary tenant write authority. Shared catalogs have explicit grants/reasons. Mixed system roles/templates are readable reference rows; ordinary callers cannot rewrite them or convert their own rows into global rows. Catalog initialization remains limited to the accepted fixed catalog, with exact authority and negative tests recorded before acceptance. No general definer or arbitrary table executor.

Audit mutation and required receipt remain in one connection/transaction. Read acceptance completes before release; uncertain-commit reconciliation remains tenant scoped. Retained receipts cannot be ordinarily changed/deleted. Both security-settings projections, Auth UserSession and legacy Session are covered.

## Threat model and evidence

The invariant covers a normal trusted application operation with missing/replaced/incorrect SQL tenant predicates. A custom GUC is not cryptographic identity. A holder of arbitrary SQL execution or stolen shared runtime credentials can attempt to set another tenant and current transaction ID; direct SQL tests must expose the actual result. The runtime adapter must reject a wrong setting within a legitimate bound request. No claim extends to cryptographic resistance against a malicious holder of the shared role.

Required gates: real PG17/pgvector role/catalog/policy matrix, physical PIDs and scope lifecycle, same-tenant nested/commit/rollback/error/reuse/concurrency, all C1 115 integration bodies, full retained 882 unit identities, official lint/build/typechecks/discovery, direct security SQL, repeated three-run concurrency, affected actual HTTP/WS and B2/B3 E2E, full broader E2E with only unchanged D1/D2 classified, official CLI empty/populated/no-op/failure/repair/dump/restore/no-op migration preservation. One fresh independent reviewer after candidate gates. Append-only external evidence, exact diff/trees/role/grants provenance, owned-fixture teardown, A-Z report. Never mark VERIFIED.

## Frozen scope and gates

Exact paths and before hashes are in IMPLEMENTATION_MANIFEST_R1.json; all later additions require a recorded pre-edit addendum. Source snapshots exclude .env and use the accepted Node 22/npm10 dependency tree. Synthetic migration owner and app credentials are distinct. Setup-owner SQL may create fixtures only; certification operations must use the app role. Current baseline: 133 suites/882 units passed; official E1 CLI passed; direct app SQL reads A+B and old setDbSession produces 42601. These observations are failures to fix, not acceptance evidence.

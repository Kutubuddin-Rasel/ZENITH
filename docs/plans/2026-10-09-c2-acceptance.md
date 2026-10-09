# P0-C2 A–Z acceptance record — candidate 2026-10-09, accepted 2026-10-10

**P0-C2 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** The one fresh reviewer returned **SAFE TO ACCEPT AS P0-C2 DONE/BLOCKED** for implementation `525b4465f71a8fc5499cdd4f6818a46fa0ad08d8`, backend `518d6863d99a90e85e7ffea4d8b3f67ebbbc5d5e`, production `e84eeaf6d910204b21eb7857a827aa202a37df9b`. No material finding remains. This record does not mark VERIFIED or grant deployment approval. The final documentation-only HEAD and source/tree parity are recorded in FINAL_STATE_R1.json.

Evidence root: /Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation. All links below are local append-only artifacts. Failed iterations remain available and are not acceptance evidence.

## A. C1 integration

Accepted C1 executable `ad0c9279cf24226b67b78b85e134fed94736404a` and documentation HEAD `f22ce00a76395ae73bbd93a046aa2b70371af656` have the same reviewed backend `ba8b5558e0dc171ae7698e907ef6f13c36296388` and production subtree `35819f15043972efd961d7b46b15fa2a4c503ec6`. Local main fast-forwarded from `395d9d12ee92fdfee88425ef5c426ebd1851c9c4` to f22. C1 remains DONE/BLOCKED, independently accepted. Final C2 candidate descends from that integrated base.

## B. Owner authorization

The owner's pasted C2 handoff directly authorizes bounded pre-deployment separated roles, normal PostgreSQL pooling, trusted transaction-local identity, forward policies, synthetic fixtures and one independent review. OWNER_HANDOFF.txt hash is `b846ccb7ed9cb9862a5966fd029b338863b6267c5bb7a474814a37e86c36b00c`. This is an approved target/local topology, not verified deployed configuration. D-18 identifies no deployed historical estate. No shared/production database, real data, deployment, push or SYSTEM authority is authorized.

## C. Starting Git state

Clean accepted f22 checkout, no unrelated owner changes; new branch `codex/p0-c2-database-tenant-enforcement`. Local main remains integrated f22 during C2. origin/main was `619c6a8e949618d1ca9f51d7acd5dac7248968f9`; no fetch/push/history rewrite. Candidate provenance separately records exact commit, ancestry, trees, changed paths and configured human author/committer.

## D. Actual database roles

Owned PostgreSQL 17/pgvector fixtures use `zenith_c2_owner` for schema/migration and `zenith_c2_app` for ordinary subject operations. Both are NOSUPERUSER/NOBYPASSRLS/NOCREATEDB/NOCREATEROLE/NOREPLICATION with zero memberships; app is NOINHERIT and owns no application objects/database. Fixture-only `zenith_fixture` prepares synthetic data, observes persisted after-state and backs up/restores. It is never injected into the app or subject adapters. Fresh E1 extension setup temporarily gives the owner superuser capability, then demotes it; populated/empty C2 upgrade succeeds after demotion. Runtime grants are schema USAGE, application DML except SELECT-only permissions/ledger, no ledger sequence/TEMP/CREATE/TRUNCATE, and explicit sixteen helper EXECUTEs. ROLE_CATALOG_R2.json, ROLE_CATALOG_MIG_R1.json and SEC actual-role catalog prove this. Production extension/grant runbooks remain open.

## E. Full physical classification

84 real tables: 79 tenant-owned or mixed, four shared, one ledger. Shared `achievements` are definitions (user progress/achievements protected); `onboarding_analytics` has only irreversible counts keyed by fixed step; `permissions` are shared definitions with runtime SELECT only; `workflow_categories` are global reference categories without owner fields. `migrations` is official CLI metadata, SELECT only at runtime. Every physical table, actual columns, ownership path, caller inventory and exclusion reason is retained in TABLE_COVERAGE_FROZEN_R1.json and the final matrix. The annex enumerates all 84, not ORM entity count.

## F. Four-command policy matrix

79 tables each have `zenith_tenant_select`, `zenith_tenant_insert`, `zenith_tenant_update`, `zenith_tenant_delete`, totaling 316 actual policies. Reads and current mutations follow persisted ownership; INSERT/UPDATE WITH CHECK validate proposed ownership and all required/optional parents. Mixed global roles/templates/junctions have explicit readonly clauses. No protected-table USING(true) or null-scope opening is installed. POLICY_COVERAGE_FINAL_R1.json contains exact current pg_get_expr expressions, command, permissiveness and role sets for every table, plus caller/rationale inventory. Nine documented owner-helper tables use NO FORCE; all 79 are enforced for the non-owner app role.

## G. Same-connection transaction identity

Runtime TenantDataSource creates TenantQueryRunner on the real TypeORM primary pool and attaches its EntityManager. The runner installs parameterized `set_config('app.current_tenant', $1, true)` plus transaction-ID/auth selectors after BEGIN on that physical connection. Missing trusted identity installs empty scope; malformed/bypass refuses. Ordinary ORM/raw queries auto-wrap one transaction; explicit/nested transactions retain identity. Before/after SQL checks reject changes/expiry or replaced GUC/XID/selectors. Parallel ORM statements on one runner serialize; manager mismatch refuses. Migration CLI uses ordinary TypeORM owner DataSource. Native pool artifacts include actual PostgreSQL PIDs/XIDs.

## H. Pool lifecycle

Fifteen cases prove absent/malformed/A/B/nested/parallel statements, legitimate GUC replacement refusal, CLS replacement/expiry, commit/rollback/exception, same-backend reuse with empty settings, simultaneous separate A/B PIDs, manager mismatch, stream completion/early close and owner startup refusal. CONC_POOL_R1/R2/R3.json repeat all fifteen, 45/45 passed. Query logs and returned PIDs are retained. Streams retain the connection/transaction until consumption or destruction, and release waits cleanup/rolls back unfinished work. Managed pooler/TLS/failover/replica operation is unqualified.

## I. GUC threat model

Actual arbitrary shared-role SQL changes app.current_tenant from A to B inside a valid transaction and reads B successfully (SEC final group). This is an observed limitation, not an unforgeable identity claim. Legitimate runtime requests attempting a different GUC are rejected in their statement by the trusted runner and rolled back. Approved C2 claim: ordinary trusted application SQL with missing/replaced/incorrect tenant predicates cannot cross the bound tenant. Arbitrary SQL injection or stolen shared DB credentials can spoof scope and named pre-tenant selectors; a stronger claim requires separate unforgeable identity/authority design.

## J. Pre-tenant authentication

Named exact user ID/email, session ID/token hash, verification token, API prefix/key ID, verified heartbeat and server-generated registration selectors preserve existing admission. They require empty tenant plus matching current transaction ID, expose selected auth rows rather than the general tenant child population, and cannot override a bound tenant. Fresh registration user/workspace/progress is atomic; caller-supplied identity/org is rejected. No new unrestricted auth role. Retained credential/API-key/HTTP/WS cases pass. Public invite redemption was already unavailable under C1; it receives no newly invented authority here.

## K. Forward migration

`backend/src/database/migrations/1791504000000-TenantRowLevelSecurity.ts` is static forward DDL plus missing-only fixed shared catalog insertion. E1 baseline remains byte-identical. Private schema, sixteen fixed-search-path functions, table RLS and 316 policies are installed through official CLI `all` transaction mode. Six fixed roles and eighteen deduplicated template definitions move initialization out of runtime constructors; existing rows are preserved. No synchronize, fake ledger, destructive data rewrite or destructive down. Applied-state repair is approved forward fix or backup restore into a new database.

## L. Effective catalog

Actual pg_class/pg_policy/pg_roles/pg_auth_members/function ownership/search_path/ACL/table grants/ledger are captured, not inferred from filenames. 84 tables owned by the owner, 79 enabled, 70 FORCE, nine NO FORCE, 316 policies, sixteen functions (twelve definer/four invoker). Startup preflight rejects unsafe roles and absent/incomplete policies. PREFLIGHT_R2.json proves a temporarily disabled projects policy boundary causes startup refusal, then successful startup after exact restoration in the isolated MIG fixture.

## M. Reads

Every protected table has missing/malformed-context negatives, A-owned positive, A-to-B and B-to-A negatives, foreign count and omitted-predicate bulk protection. Executed join/pagination/aggregate/document array-to-vector and issue embedding_vector(1536) queries exclude B and return A. Issue vector proof is ISSUE_VECTOR_R1.json; SEC includes document joins. Existing array/vector schema distinction is preserved; this does not certify RAG quality or fix P5 retrieval debt.

## N. Writes

Every protected table exercises same-owner UPDATE, foreign UPDATE/DELETE zero affected, foreign/no-context INSERT 42501, omitted-predicate bulk foreign exclusion, and actual FK/scalar proposed-parent denials. Sixty-one leaf/junction tables additionally exercise own DELETE and INSERT successfully. Root/business positives remain covered by real C1/whole-app bodies. Transactions roll back probe effects; independent bootstrap observations verify C1 denied after-state. Database PK/FK ownership refusals map to C1 authorization without hiding required-audit ACL failures. Empty legitimate cleanup/CAS remains valid; explicit foreign Session identities/user bulk operations reject.

## O. Direct SQL matrix

RLS_SECURITY_R8.json: 89/89 groups, 3,693 executed SQL/result/error records, actual `zenith_c2_app`, non-owner/NOBYPASSRLS. It covers all 79 private A/B pairs, typed revisions, non-owning descriptive metadata, valid writes, retained audit, helpers, global catalogs, owner/policy/schema/TRUNCATE/ledger/sequence refusals, row_security=off refusal and spoofing. Expected 42501 denials are distinguished from zero rows and successful positives; invalid SQL errors are never certification. Earlier iterations (fixture shared-junction selection, wrong vector operand and nonexistent permission columns) are preserved as failed harness runs.

## P. Indirect owners and junctions

Policies use actual projects/users/issues/documents/integrations and other parent links, require all owning paths to agree, and deny foreign proposed parents. All tenant junctions are independently exercised. Revision ownership follows typed persisted targets, rejects unknown type/foreign target, never trusts snapshot tenant metadata. Attachment history retains its persisted project with live-edge consistency; absent/deleted revision targets deny. Six self-parent helpers avoid actual recursive-policy failures. No fabricated tenant column.

## Q. Audit and session compatibility

Required mutation plus receipt remains one PostgreSQL transaction; read receipt acceptance precedes data release. Original sixteen audit cases pass including ACL outages, held release, retry identity, unknown-commit reconciliation and retention. Auth UserSession and legacy Session follow current persisted User ownership; both user_security_settings projections remain protected. Session audit org derives from trusted bound tenant instead of optional event metadata/SYSTEM fallback. Retained ordinary audit UPDATE/DELETE return zero; own receipt INSERT succeeds. Audit projectId is historical descriptive metadata, while org is ownership; notification org metadata likewise cannot replace persisted user ownership, explicitly tested.

## R. Helpers and grants

Twelve narrowly parameterized definer helpers inspect exact auth/self-parent relationships or increment an existing fixed global template counter by one. Owner NOSUPER/NOBYPASS, fixed pg_catalog search_path, qualified table references, no PUBLIC EXECUTE, exact app grants, no table-name/dynamic SQL selector. Nine NO FORCE tables: users, api_keys, attachments, project_templates, roles, issues, workflows, releases, ip_access_rules. No new view bypass. Negative foreign/absent-context helper calls return false; runtime cannot replace functions, alter policies, disable RLS, SET ROLE owner, create schema objects, truncate or mutate ledger/use ledger sequence. Owner credentials remain privileged and excluded from runtime.

## S. MIG and recovery

Separate fresh MIG fixture: official E1 baseline, all 79 A/B private fixtures (162 pre-upgrade rows including ledger/shared refs), retained receipt; capture before; deliberate division-by-zero after substantive C2 DDL/catalog insertion; natural CLI exit 1/22012 + ROLLBACK; exact full before/after equality (rows, constraints, owners, sequence, ledger, no policies/helpers left). Unmodified C2 forward rerun and empty-baseline upgrade both exit 0 as demoted owner. 162 original rows/IDs/relations/constraints survive; 289 final rows reflect only fixed missing catalogs and official ledger insert. Discovery and second-run no-op pass. Actual custom pg_dump/restore preserves rows/owners/policies/functions/sequence/ledger/PK/FK/unique constraints; restored official no-op passes and app-role visibility checks pass all 79 tables. Two preexisting resource_conflicts CHECK casts normalize on restore; raw differences retained, every allowed status/severity and invalid 23514 refusal tested. Archive SHA/commands are in MIG_BACKUP_RECEIPT_R1.json. No destructive down tested.

## T. Q / UNIT / DISC

Official lint, build, typecheck, typecheck:all and discovery pass naturally. Lint: zero errors, five inherited warnings; configured architecture import rules are included and unchanged. UNIT 135 suites/894 passed, zero skipped/todo; all 882 baseline test instances retained by path/fullName multiset (two duplicate test.each names are counted correctly), twelve added. Composition 2 suites/7 bodies pass. Official `npm run test:fixtures -- integration` also passes on a newly provisioned E1+C2 database with separated roles, all 130 INT bodies, and natural owned teardown. Exact source snapshots, command arrays, exits, logs, host PIDs and identity comparisons are retained. Type-only lint fixes and fixture launcher project selection are bounded corrections, not weakened assertions.

## U. INT / SEC / CONC

Full applicable INT 7 suites/130 actual bodies pass: retained C1 115 identities plus fifteen real C2 pool cases. Original 45 native case dispositions remain satisfied; 32 persisted-owner and sixteen audit cases remain protected. CONC_R1/R2/R3 each execute all 93 real native cases as app role: 279/279 dispositions, separate PostgreSQL ownership-transfer contenders and required-audit probes. CONC_POOL_R1/R2/R3 adds 45/45 physical-pool cases. SEC 89 groups/3,693 SQL records plus issue-vector and post-restore 79-table SQL proof. Setup/backup observers are explicitly separate authority. Recorded child process PIDs and SQL PID/XID evidence accompany artifacts. One repeat overlapped the full INT run; both passed, and the following repeats ran sequentially to avoid shared ACL fault interference.

## V. Affected and broader E2E

Affected actual AppModule/global middleware/guards/interceptors HTTP/WS selection: 78/78 bodies, natural exit 0 (tenant-context 10, credentials 31, admission 37). Includes same/foreign Session administration, audit-backed paths, authenticated tenant binding, HTTP/WS JWT/API-key/Redis/CSRF/proxy/rate/SAML containment. Full suite 85 bodies: 83 pass, only unchanged D1 OAuth 302 expected/500 actual and D2 encrypted credential material returned. Their original assertions remain unchanged; no C2-owned E2E failure remains.

## W. Earlier milestone behavior

C1 mandatory scope, current parent ownership, scoped builders, locks, unsafe-manager refusal, lifetime revocation, audit atomicity/before-release/replay/retention remain enforced. B1/B2/B3 admission/invalidation/security suites remain green. Global project discovery, selected jobs/sweeps/admin purge/cross-tenant operations remain unavailable; no schema-owner runtime path, blanket policy or SYSTEM restoration. No additional demonstrated normal tenant workflow remains broken. D-19 operating policy and D-24 local-only qualification remain open.

## X. Scope and provenance

Initial IMPLEMENTATION_MANIFEST_R1.json and later bounded addenda capture before hashes and reasons; C2_SNAPSHOT and final candidate receipts retain exact source hashes. One deviation is disclosed: SessionAuditor unit test filename was added after its production addendum without separately prelisting that filename; DESIGN_ADDENDUM_R5 records the late declaration for reviewer disposition. No dependencies, compiler strictness, accepted history or unrelated product milestone changed. Commit uses configured `Kutubuddin-Rasel <raselvai257@gmail.com>` as author/committer, no bot/AI trailers. Failed source snapshots remain distinct. Final evidence index includes SHA-256 of exact final artifacts and source, without a self-referential hash claim.

## Y. Independent review

One fresh context `/root/c2_final_independent_security_review`, separate from implementation, reviewed exact f22-to-`525b4465f71a8fc5499cdd4f6818a46fa0ad08d8` and all 27 owner categories. Its initial turn hit a usage limit before a verdict; the same context resumed after the owner's continue instruction. It changed no source and spawned no further reviewer.

Verdict: **SAFE TO ACCEPT AS P0-C2 DONE/BLOCKED**, no material acceptance findings. Fresh independent evidence: **95/95 groups**, **3,083 direct SQL records**, **354 actual runtime SQL records**, all 79 protected tables, 111 foreign-parent refusals, twelve overlapping A/B pairs on distinct PIDs, pool/stream cleanup, helpers, pre-tenant selection and live restored 79-table reads. It recomputed all 542 indexed artifact hashes, compared all 316 actual policy expressions, verified source parity and UNIT/INT identity retention, and independently checked rollback/preservation/restore evidence. It explicitly accepts the qualified bare-GUC threat limit under the handoff. The late SessionAuditor test declaration is a disclosed, non-blocking process deviation, not perfect predeclaration.

The reviewer did not independently rerun every author gate or the migration recovery rehearsal; it inspected their executable artifacts and ran the bounded fresh probes. [Independent review](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/independent-review-r1/REVIEW_R1.md) and [machine-readable review](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/independent-review-r1/REVIEW_R1.json) retain exact SHA, category assessments, qualifications and SQL sources/results.

## Z. Status and next step

**P0-C2 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** Local implementation is complete and independently accepted with actual role/policy/SQL proof. Unresolved: production topology/credentials/TLS/managed pooler/failover/rollout, remote CI, global D-24, D-19 operational retention/authority policy, unchanged D1/D2. No VERIFIED claim, push, deployment or C3. All six containers and three networks in the three uniquely owned C2 fixture projects were removed after review; backup and append-only evidence are preserved. All recorded implementation host processes exited. Old PID57833 was reused by an unrelated system process and was not signaled. CLEANUP_R1.json records natural zero exits and empty owned-resource queries. Local main remains f22; C2 stays on its integration-ready branch. No C3 starts automatically.

## Physical policy annex

For every protected row, the four policy names in F apply; exact USING/WITH CHECK is in the linked actual matrix. Shared exclusions are explicit above. Frozen ownership-path descriptions are navigation aids; current catalog expressions are authoritative for database semantics.

| Physical table | Class | FORCE | Ownership path / exclusion |
|---|---|---|---|
| access_rule_history | direct | YES | actor -> users |
| achievement_progress | indirect | YES | (EXISTS (SELECT 1 FROM "users" "achievement_progress_scalar_0" WHERE "achievement_progress_scalar_0"."id" = "achievement_progress"."userId" AND ("achievement_progress_scalar_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("achievement_progress"."userId" IS NULL OR EXISTS (SELECT 1 FROM "users" "achievement_progress_scalar_0" WHERE "achievement_progress_scalar_0"."id" = "achievement_progress"."userId" AND ("achievement_progress_scalar_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) |
| achievements | shared catalog/aggregate | Excluded | Global achievement definitions, separate user achievement/progress rows are protected. |
| ai_feedback | direct | YES | "ai_feedback"."tenantId" = '11111111-1111-1111-1111-111111111111' |
| ai_prediction_logs | indirect | YES | (EXISTS (SELECT 1 FROM "issues" "ai_prediction_logs_scalar_0" WHERE "ai_prediction_logs_scalar_0"."id" = "ai_prediction_logs"."issueId" AND ((EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_0"."id" = "ai_prediction_logs_scalar_0"."projectId" AND ("ai_prediction_logs_scalar_0_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')) OR EXISTS (SELECT 1 FROM "workflow_statuses" "ai_prediction_logs_scalar_0_owner_1" WHERE "ai_prediction_logs_scalar_0_owner_1"."id" = "ai_prediction_logs_scalar_0"."statusId" AND ((EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("ai_prediction_logs_scalar_0_owner_1"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) AND ("ai_prediction_logs_scalar_0"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_0"."id" = "ai_prediction_logs_scalar_0"."projectId" AND ("ai_prediction_logs_scalar_0_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("ai_prediction_logs_scalar_0"."statusId" IS NULL OR EXISTS (SELECT 1 FROM "workflow_statuses" "ai_prediction_logs_scalar_0_owner_1" WHERE "ai_prediction_logs_scalar_0_owner_1"."id" = "ai_prediction_logs_scalar_0"."statusId" AND ((EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("ai_prediction_logs_scalar_0_owner_1"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))))))))) AND ("ai_prediction_logs"."issueId" IS NULL OR EXISTS (SELECT 1 FROM "issues" "ai_prediction_logs_scalar_0" WHERE "ai_prediction_logs_scalar_0"."id" = "ai_prediction_logs"."issueId" AND ((EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_0"."id" = "ai_prediction_logs_scalar_0"."projectId" AND ("ai_prediction_logs_scalar_0_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')) OR EXISTS (SELECT 1 FROM "workflow_statuses" "ai_prediction_logs_scalar_0_owner_1" WHERE "ai_prediction_logs_scalar_0_owner_1"."id" = "ai_prediction_logs_scalar_0"."statusId" AND ((EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("ai_prediction_logs_scalar_0_owner_1"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) AND ("ai_prediction_logs_scalar_0"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_0"."id" = "ai_prediction_logs_scalar_0"."projectId" AND ("ai_prediction_logs_scalar_0_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("ai_prediction_logs_scalar_0"."statusId" IS NULL OR EXISTS (SELECT 1 FROM "workflow_statuses" "ai_prediction_logs_scalar_0_owner_1" WHERE "ai_prediction_logs_scalar_0_owner_1"."id" = "ai_prediction_logs_scalar_0"."statusId" AND ((EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("ai_prediction_logs_scalar_0_owner_1"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "ai_prediction_logs_scalar_0_owner_1_owner_0" WHERE "ai_prediction_logs_scalar_0_owner_1_owner_0"."id" = "ai_prediction_logs_scalar_0_owner_1"."projectId" AND ("ai_prediction_logs_scalar_0_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))))))))) |
| ai_suggestions | indirect | YES | issue -> issues, reviewedBy -> users |
| api_keys | pre-tenant identity plus tenant-owned | NO | user -> users, project -> projects |
| attachment_history | indirect | YES | Persisted projectId ownership survives attachment deletion; validate current attachment association when it exists |
| attachments | indirect | NO | project -> projects, issue -> issues, release -> releases, uploader -> users, sprint -> sprints, comment -> comments |
| audit_logs | audit | YES | user -> users |
| automation_rules | direct | YES | organization -> organizations, project -> projects, creator -> users |
| board_columns | indirect | YES | board -> boards, workflowStatus -> workflow_statuses |
| boards | indirect | YES | project -> projects |
| comments | indirect | YES | issue -> issues, author -> users |
| components | indirect | YES | project -> projects |
| custom_field_definitions | direct | YES | organization -> organizations, project -> projects |
| custom_field_values | indirect | YES | issue -> issues, definition -> custom_field_definitions |
| deployment_webhooks | indirect | YES | project -> projects |
| document_segments | indirect | YES | document -> documents |
| documents | indirect | YES | project -> projects |
| external_data | indirect | YES | integration -> integrations |
| integration_sync_logs | indirect | YES | integration -> integrations |
| integrations | direct | YES | "integrations"."organizationId" = '11111111-1111-1111-1111-111111111111' |
| invites | indirect | YES | invitee -> users, inviter -> users |
| ip_access_rules | direct | NO | user -> users, creator -> users |
| issue_components | junction | YES | component -> components, issue -> issues |
| issue_labels | junction | YES | label -> labels, issue -> issues |
| issue_links | indirect | YES | sourceIssue -> issues, targetIssue -> issues |
| issue_releases | junction | YES | release -> releases, issue -> issues |
| issues | indirect | NO | project -> projects, parent -> issues, workflowStatus -> workflow_statuses, assignee -> users, reporter -> users |
| labels | indirect | YES | project -> projects |
| login_history | pre-tenant identity plus tenant-owned | YES | user -> users |
| migrations | migration ledger | Excluded | CLI ledger |
| notifications | direct | YES | user -> users |
| onboarding_analytics | shared catalog/aggregate | Excluded | Irreversible aggregate counts keyed only by fixed step enum; no user/tenant/content fields. |
| onboarding_progress | pre-tenant identity plus tenant-owned | YES | user -> users, project -> projects |
| organization_invitations | direct | YES | organization -> organizations, invitedBy -> users |
| organization_settings | direct | YES | organization -> organizations |
| organizations | pre-tenant identity plus tenant-owned | YES | id is tenant |
| permissions | shared catalog/aggregate | Excluded | Shared permission definitions; no tenant resource content. Existing fixed catalog initialization only. |
| preference_history | indirect | YES | user -> users |
| project_access_settings | indirect | YES | project -> projects |
| project_members | indirect | YES | project -> projects, user -> users |
| project_metrics | direct | YES | "project_metrics"."organizationId" = '11111111-1111-1111-1111-111111111111' |
| project_security_policies | indirect | YES | project -> projects, updatedBy -> users |
| project_templates | mixed tenant/shared | NO | Mixed fixed system catalog and creator-owned custom templates; createdBy text -> users.id::text -> organizationId |
| projects | direct | YES | organization -> organizations |
| release_attachments | indirect | YES | release -> releases, uploader -> users |
| releases | indirect | NO | project -> projects |
| resource_allocations | indirect | YES | user -> users, project -> projects, userCapacity -> user_capacity, createdBy -> users |
| resource_conflicts | indirect | YES | user -> users, resolvedBy -> users |
| resource_forecasts | indirect | YES | project -> projects |
| revisions | indirect | YES | (("revisions"."entityType" = 'Project' AND EXISTS (SELECT 1 FROM "projects" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ("revisions_revision"."organizationId" = '11111111-1111-1111-1111-111111111111'))) OR ("revisions"."entityType" = 'Issue' AND EXISTS (SELECT 1 FROM "issues" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')) OR EXISTS (SELECT 1 FROM "workflow_statuses" "revisions_revision_owner_1" WHERE "revisions_revision_owner_1"."id" = "revisions_revision"."statusId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_1_owner_0" WHERE "revisions_revision_owner_1_owner_0"."id" = "revisions_revision_owner_1"."projectId" AND ("revisions_revision_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision_owner_1"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_1_owner_0" WHERE "revisions_revision_owner_1_owner_0"."id" = "revisions_revision_owner_1"."projectId" AND ("revisions_revision_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) AND ("revisions_revision"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision"."statusId" IS NULL OR EXISTS (SELECT 1 FROM "workflow_statuses" "revisions_revision_owner_1" WHERE "revisions_revision_owner_1"."id" = "revisions_revision"."statusId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_1_owner_0" WHERE "revisions_revision_owner_1_owner_0"."id" = "revisions_revision_owner_1"."projectId" AND ("revisions_revision_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision_owner_1"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_1_owner_0" WHERE "revisions_revision_owner_1_owner_0"."id" = "revisions_revision_owner_1"."projectId" AND ("revisions_revision_owner_1_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))))))))) OR ("revisions"."entityType" = 'Sprint' AND EXISTS (SELECT 1 FROM "sprints" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) OR ("revisions"."entityType" = 'Board' AND EXISTS (SELECT 1 FROM "boards" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) OR ("revisions"."entityType" = 'Release' AND EXISTS (SELECT 1 FROM "releases" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) OR ("revisions"."entityType" = 'Label' AND EXISTS (SELECT 1 FROM "labels" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111')))))) OR ("revisions"."entityType" = 'Component' AND EXISTS (SELECT 1 FROM "components" "revisions_revision" WHERE "revisions_revision"."id"::text = "revisions"."entityId" AND ((EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("revisions_revision"."projectId" IS NULL OR EXISTS (SELECT 1 FROM "projects" "revisions_revision_owner_0" WHERE "revisions_revision_owner_0"."id" = "revisions_revision"."projectId" AND ("revisions_revision_owner_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))))))) |
| role_permissions | mixed tenant/shared | YES | Persisted roleId: tenant-owned roles plus read-only fixed shared system-role references |
| roles | mixed tenant/shared | NO | parentRole -> roles, permissions -> permissions |
| saml_configs | direct | YES | createdBy -> users, organization -> organizations |
| satisfaction_metrics | indirect | YES | (EXISTS (SELECT 1 FROM "users" "satisfaction_metrics_scalar_0" WHERE "satisfaction_metrics_scalar_0"."id" = "satisfaction_metrics"."userId" AND ("satisfaction_metrics_scalar_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("satisfaction_metrics"."userId" IS NULL OR EXISTS (SELECT 1 FROM "users" "satisfaction_metrics_scalar_0" WHERE "satisfaction_metrics_scalar_0"."id" = "satisfaction_metrics"."userId" AND ("satisfaction_metrics_scalar_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) |
| satisfaction_surveys | indirect | YES | (EXISTS (SELECT 1 FROM "users" "satisfaction_surveys_scalar_0" WHERE "satisfaction_surveys_scalar_0"."id" = "satisfaction_surveys"."userId" AND ("satisfaction_surveys_scalar_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) AND ("satisfaction_surveys"."userId" IS NULL OR EXISTS (SELECT 1 FROM "users" "satisfaction_surveys_scalar_0" WHERE "satisfaction_surveys_scalar_0"."id" = "satisfaction_surveys"."userId" AND ("satisfaction_surveys_scalar_0"."organizationId" = '11111111-1111-1111-1111-111111111111'))) |
| search_analytics | indirect | YES | orgId plus persisted userId; both must agree |
| search_index | indirect | YES | integration -> integrations |
| sessions | indirect | YES | user -> users |
| skill_matrix | indirect | YES | user -> users |
| sprint_issues | junction | YES | sprint -> sprints, issue -> issues |
| sprint_snapshots | indirect | YES | sprint -> sprints |
| sprints | indirect | YES | project -> projects |
| telemetry_daily_metrics | direct | YES | "telemetry_daily_metrics"."organizationId" = '11111111-1111-1111-1111-111111111111' |
| two_factor_auth | pre-tenant identity plus tenant-owned | YES | user -> users |
| usage_records | direct | YES | organization -> organizations |
| user_achievements | indirect | YES | achievement -> achievements |
| user_capacity | indirect | YES | user -> users |
| user_preferences | indirect | YES | user -> users |
| user_security_settings | pre-tenant identity plus tenant-owned | YES | user -> users |
| user_sessions | pre-tenant identity plus tenant-owned | YES | user -> users |
| users | pre-tenant identity plus tenant-owned | NO | organization -> organizations |
| watchers | indirect | YES | user -> users, project -> projects, issue -> issues |
| webhook_logs | indirect | YES | webhookId -> webhooks.projectId -> projects.organizationId |
| webhooks | indirect | YES | project -> projects |
| work_logs | indirect | YES | project -> projects, issue -> issues, user -> users |
| workflow_categories | shared catalog/aggregate | Excluded | Global category reference schema has no owner. Existing category catalog initialization/management, no tenant rows. |
| workflow_executions | indirect | YES | workflow -> workflows |
| workflow_statuses | indirect | YES | project -> projects, category -> workflow_categories |
| workflow_templates | direct | YES | organization -> organizations, creator -> users |
| workflow_transitions | indirect | YES | project -> projects, fromStatus -> workflow_statuses, toStatus -> workflow_statuses |
| workflows | direct | NO | organization -> organizations, project -> projects, parentWorkflow -> workflows, creator -> users |

[Actual 84-table coverage and 316 policy expressions](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/POLICY_COVERAGE_FINAL_R1.json). [All executed direct security SQL](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/RLS_SECURITY_R8.json). [Command/exit history](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/COMMANDS.jsonl).

[Exact reviewed candidate](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/CANDIDATE_R1.json). [Gate/source parity](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/GATE_SOURCE_PARITY_R1.json). [Final Git state](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/FINAL_STATE_R1.json). [Owned teardown](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c2-implementation/CLEANUP_R1.json).

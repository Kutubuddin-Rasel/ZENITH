# P0-C1 local implementation and acceptance record — 2026-10-09

**P0-C1 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** All C1-owned local implementation gates pass. Broader E2E remains nonzero for the existing D1/D2 defects. Production operating policy, rollout, remote CI and C2 RLS qualification remain open. This is not VERIFIED.

Corrected executable candidate: `ad0c9279cf24226b67b78b85e134fed94736404a`; backend `ba8b5558e0dc171ae7698e907ef6f13c36296388`; production source `35819f15043972efd961d7b46b15fa2a4c503ec6`. Main remains `395d9d12ee92fdfee88425ef5c426ebd1851c9c4`. The initial functional commit `82fdda6` keeps the inseparable scope/context/read/write/audit contract and caller bindings together; a second bounded commit `ad0c927` corrects the independent Session finding. No independently tested intermediate read/write/audit stages are claimed.

## A. Owner D-19 decision

The repository owner directly submitted [the approval handoff](</Users/kutubuddin/.codex/attachments/5bd4d468-de40-429b-95ee-5a996cbfc8d9/Pasted text.txt>), SHA256 `90baa133b5cecd5f2c4cafe315bc5de2e355a1185a0d810ac93d7ceb9d1a774f`. [STARTUP.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/STARTUP.json) and [OWNER_HANDOFF.txt](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/OWNER_HANDOFF.txt) retain the exact source.

D-19: **APPROVED FOR BOUNDED P0-C1 IMPLEMENTATION — PRODUCTION OPERATING POLICY AND ROLLOUT STILL OPEN**. PostgreSQL is required acceptance authority; mutation and receipt share a transaction/connection; read acceptance commits before release; failed acceptance denies; operation identity binds intent; required records are held. No individual SYSTEM, global population or emergency operation was approved. Retention, production readers, grant authority, recovery ownership, operation allowlists and rollout remain owner decisions.

## B. Starting repository state

Clean branch `codex/p0-c1-tenant-isolation` at documentation-only `b99aeeed2778159a73cf9f7917d77d27b450e99d`; main/base/merge-base `395d9d12ee92fdfee88425ef5c426ebd1851c9c4`. Accepted backend `d322511c16bf28f9c3e41e8d26779b80ccd62a00`, production `5edf10ede98ef2d1aa6b1fcf2ee53a76c6f7b0bf`. Startup commands, log and human Git identity are in [STARTUP.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/STARTUP.json). E1/A3/B1/B2/B3 history was retained; no reset/rebase/merge/push/deployment.

## C. C1 implementation architecture

Reuse TenantRepositoryFactory and the existing repository adapters. Mandatory authenticated CLS scope reaches ordinary persistence; a constrained read builder adds immutable validated current-tenant ownership during SQL assembly. Writes lock current rows/parents on the mutation transaction. Direct/common adapters use the same boundary. No global ORM patch or replacement persistence framework, new dependency, module cycle, CQRS redesign or RLS policy.

Pre-tenant credential/policy lookup stays in existing narrow B1/B2/B3 contracts. Shared fixed catalogs remain intentionally readable; ordinary tenant writes never become global. Fresh registration provisions only a new identity and its initial onboarding row atomically. Required audit acceptance grants no additional authority. Unapproved system/emergency paths refuse.

## D. All original 45 cases

Before: 13 expectations met / 32 unmet. After: all 45 pass. The 32 include disclosures, foreign mutations, capability/lifecycle defects, missing controlled refusal and broken query availability; they are not 32 distinct leaks. Twenty-six original unmet expectations are fixed, six are reclassified by exact owner authority, and all thirteen original passes remain.

[CASE_TO_FIX_FINAL_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/CASE_TO_FIX_FINAL_R2.json) retains complete original before/after observations, actor identities, SQL/parameters and foreign rows. Original readiness/replay artifacts remain unchanged. The frozen initial PENDING mapping is preserved; the final disposition artifact supersedes it without rewriting provenance.

| Exact case | Before | After | Disposition |
|---|---|---|---|
| R01 missing context wrapper | FAIL | PASS | Fixed by C1: Mandatory scope before owned repository execution. |
| R02 explicit foreign filter overwritten | FAIL | PASS | Fixed by C1: Explicit foreign FindOptions reject 403; no silent rewrite. |
| R03 foreign project ID common adapter | FAIL | PASS | Fixed by C1: Common Project adapter uses protected factory. |
| R04 where replaces wrapper predicate | FAIL | PASS | Fixed by C1: Caller WHERE enclosed; final current-owner predicate survives replacement. |
| R05 orWhere escapes wrapper predicate | FAIL | PASS | Fixed by C1: Caller OR enclosed before mandatory ownership. |
| R06 foreign joined comments | FAIL | PASS | Fixed by C1: Every mapped owned joined alias receives scope. |
| R07 count replacement | FAIL | PASS | Fixed by C1: Count builder retains protected ownership. |
| R08 pagination common adapter | FAIL | PASS | Fixed by C1: Common pagination data and count remain scoped. |
| R09 indirect comment keyset | FAIL | PASS | Fixed by C1: Comment follows current persisted Issue→Project. |
| R10 raw builder parameter replacement clone | FAIL | PASS | Fixed by C1: Immutable validated tenant literal; clone remains protected and conflicting tenant input rejects. |
| R11 unsafe manager raw SQL | FAIL | PASS | Fixed by C1: Raw manager/query capability denied before SQL. |
| R12 same-tenant wrapper and collaborator positive | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| R13 safe composed andWhere foreign denied | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| R14 common foreign organization argument | FAIL | PASS | Fixed by C1: Contradictory explicit organization parameter refuses. |
| R15 analytics raw SQL foreign denied | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| R16 analytics missing context denies | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| R17 analytics same tenant positive | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| R18 reports indirect ownership invalid column | FAIL | PASS | Fixed by C1: Actual Issue→Project SQL fixes 42703 and same-tenant aggregate works; baseline was availability, not foreign disclosure. |
| R19 indirect attachment read foreign | FAIL | PASS | Fixed by C1: Attachment parent paths validated in actual persisted ownership. |
| R20 current system global project scheduling | FAIL | PASS | Owner reclassified: Owner Phase0 conditions5/11: no global scheduling authority approved; explicit refusal replaces an unauthorized system discovery positive. |
| R21 audit stats where replaces tenant | FAIL | PASS | Fixed by C1: All audit aggregate branches retain current tenant. |
| W01 insert indirect foreign parent | FAIL | PASS | Fixed by C1: Foreign persisted parent refuses inside mutation transaction. |
| W02 partial foreign ID save wrapper | FAIL | PASS | Fixed by C1: Partial-ID save loads/locks current persisted owner. |
| W03 foreign ID delete common adapter | FAIL | PASS | Fixed by C1: Common remove checks ownership before DB delete; baseline hard-delete FK23503 was incidental constraint, not authorization. |
| W04 bulk update raw wrapper builder | FAIL | PASS | Fixed by C1: Read-only facade denies update conversion; scoped mutation contract bounds targets. |
| W05 bulk delete raw wrapper builder | FAIL | PASS | Fixed by C1: Read-only facade denies delete conversion; scoped deletion validates owners/cascades. |
| W06 missing context foreign save | FAIL | PASS | Fixed by C1: Mandatory current scope before transaction/write. |
| W07 indirect existing comment mutation | FAIL | PASS | Fixed by C1: Comment current parent checked/locked on mutation connection. |
| W08 same tenant authorized write | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| W09 real denial rolls back preceding write | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| W10 full foreign remove wrapper denied | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| W11 soft-delete factory foreign ID | FAIL | PASS | Fixed by C1: Soft delete validates current row instead of payload-only organization. |
| W12 indirect attachment mutation | FAIL | PASS | Fixed by C1: Attachment current owner locked and foreign mutation refuses. |
| W13 foreign comment delete actual adapter | FAIL | PASS | Fixed by C1: Real Comment adapter remove refuses foreign persisted owner. |
| W14 bulk indirect delete unsafe manager | FAIL | PASS | Fixed by C1: Unsafe manager denied; no cross-tenant bulk delete through raw manager. |
| C01 overlap independent tenant transactions 0 | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| C01 overlap independent tenant transactions 1 | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| C01 overlap independent tenant transactions 2 | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| C02 nested new context restore and throw cleanup | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| C03 nested bypass loses outer privilege | FAIL | PASS | Owner reclassified: Owner Phase0 conditions4/5/11: no valid outer ambient bypass exists to restore; nested grant attempts both refuse, tenant scope remains unchanged. |
| C04 detached async inherits privileged context | FAIL | PASS | Owner reclassified: Owner Phase0 conditions4/5/11: forged/detached ambient bypass grants nothing; actual detached lifetime revocation separately proved by D19-11 and UNIT. |
| C05 context outside request clean | PASS | PASS | Retained regression: Original expected secure positive/negative remains passing without weakening. |
| C06 bypass throw without interceptor finally | FAIL | PASS | Owner reclassified: Owner Phase0 conditions4/5/11: enabling ambient privilege always refuses, including throw paths; no unpaired live capability is available. |
| A01 bound writer real Redis admission | FAIL | PASS | Owner reclassified: Owner Phase0 conditions1/4/7: Redis admission is supplemental diagnostic delivery, not required acceptance; even successful queue admission cannot enable bypass. Required authority is separately real-PG-tested D19-01..16. |
| A02 real Redis write refusal swallowed; bypass still enabled | FAIL | PASS | Owner reclassified: Owner Phase0 conditions1/4/7: supplemental Redis failure remains non-authoritative, and bypass refuses independently; actual PG audit refusal prevents release/mutation in D19-03/05/16. |

Harness calibration is explicit: remove tests use their known foreign fixture row because protected lookup now returns null; controlled 403 is allowed where the approved outcome permits refusal. SQL/setup errors never count as authorization. Unapproved ambient positives are replaced by refusal according to owner conditions4/5/11; no fabricated SYSTEM positive. [HARNESS_ADAPTATIONS_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/HARNESS_ADAPTATIONS_R1.json) retains the changes.

## E. Scope inventory

The pre-edit manifest declared 58 paths. [IMPLEMENTATION_MANIFEST.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/IMPLEMENTATION_MANIFEST.json), numbered scope addenda and [SCOPE_RECONCILIATION_FINAL_R4.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/SCOPE_RECONCILIATION_FINAL_R4.json) retain exact paths, baseline/current hashes and justifications. The initial functional commit changes 181 backend paths; the bounded Session correction adds two previously unchanged adapters (183 backend paths total, 14 new files). The full declared scope is 187 paths including 4 docs. Addendum27 predates every F1 correction edit and lists 8 owning paths. Most consumer edits bind an existing repository to the existing factory; no unrelated formatting sweep. Documentation adds the approved decision, implementation plan, roadmap and this report.

Two process deviations are disclosed: addendum08 recorded the owning required-audit TS test after creation; addendum23 recorded the one-line JWT resolver actor extraction during editing rather than before. Neither expanded production authority. They remain deviations from the pre-edit rule, and are not presented as compliant predeclarations. All other changed paths have declarations. Later bounded password/cache corrections have pre-edit addenda24/26. The independent Session correction has pre-edit addendum27.

## F. C1.1 read enforcement

Missing scope refuses before owned reads. Explicit contradictory tenant FindOptions/parameters reject instead of silently rewriting. Caller `.where` and `.orWhere` are enclosed before mandatory ownership is appended at SQL assembly. Clone, count, pagination and parameter changes cannot replace that ownership. Builder manager/connection/expressionMap/queryRunner/metadata, write conversion, raw callbacks and unsupported subqueries refuse. Reflection/property/prototype mutations are guarded. This is a controlled adapter contract, not a claim that every arbitrary SQL expression in the entire repository is automatically secured.

## G. Direct and indirect query ownership

Project→Organization, Issue→Project, Comment→Issue→Project and actual Attachment parent paths use current mapped ownership. Every owned joined alias is constrained. Virtual scalar FKs and the seven supported typed Revision targets resolve through persisted parents; snapshots and unknown/hard-deleted types grant no ownership. RAG vector SQL uses actual persisted Document→Project ownership before provider/SQL execution. Reports use actual Issue→Project joins; the baseline R18 `42703` was availability failure, not foreign disclosure.

The legacy enterprise Session store and user-existence adapter now use the same factory: Session → current persisted User → Organization. Reads, counts, expired cleanup selection and creates/partial/bulk updates require ordinary tenant context. C1P-30..32 exercise actual adapters, foreign and missing context, exclusion/counts, insertion/reparenting, bulk refusal and persisted User ownership transfer.

Warm report caches now require current persisted Project ownership before cache access and use tenant/project keys. Missing context, forged explicit org, foreign projects and an ownership transfer reject before Redis read; same-owner cached data remains available (C1P-29).

## H. Audit reads and aggregates

Every ordinary audit read/export/statistics branch validates current tenant and retains its predicate. R21 proves own totals and excludes foreign categories/users/projects. Cleanup/archive require current tenant and `isRetained=false`. No SYSTEM audit population exists in this schema/implementation; no global audit-reader role was invented.

## I. C1.2 write enforcement

Create/insert/save/partial-ID/update/delete/remove/soft-delete/restore/upsert and transaction-bound related repositories validate current rows and supplied parent keys on the mutation connection. Explicit foreign tenant, foreign child/reassignment and mixed bulk targets refuse. A denied B operation rolls back a preceding A write. Dynamic SQL callbacks and unsafe raw manager capabilities refuse. Same-tenant scalar-owner, cascade, multi-entity board/project/membership/registration and credential-CAS positives pass.

## J. Persisted ownership and races

FOR UPDATE locks persisted targets and relevant parents before mutation; upsert serializes the unique slot with an advisory transaction lock. C1P-18 observes distinct PostgreSQL PIDs and a real competing ownership-transfer transaction waiting on the held lock; after the transfer commits, the former tenant is denied. D19 duplicate/conflict/outage cases use independent overlapping connections. All repeat evidence is in [CONC_FINAL_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/CONC_FINAL_R2.json).

Cascade evidence is qualified: accepted CustomFieldDefinition→Project FK is NO ACTION despite entity cascade metadata. Its before-fix delete failed23503 and preserved the foreign row; this was not a reproduced foreign cascade deletion. C1 now gives controlled403 for the malformed foreign child. Board→BoardColumn has an actual DB CASCADE; same-tenant cascade deletion passes. E1 schema/metadata drift was not silently repaired.

## K. Context lifecycle

JWT/API-key guards bind tenant/actor after accepted credential/current-owner validation; the core JWT guard now binds before the supplemental protected Session lookup while preserving user/org/password-generation/expiry/lock checks and response-bound revocation; the interceptor closes the scope, with response finish/close revocation. Socket board methods create a fresh bounded authenticated scope and close it. Tenant/actor replacement refuses. No ambient boolean/admin/job/explicit org creates privilege. A shared active lifetime object invalidates detached references; nested fresh CLS scopes restore the parent after return/throw. Original C01 overlap/C02 cleanup and new UNIT/D19-11 revocation pass. Missing job context stays missing, rather than inferred from payload.

## L. System/privileged operation matrix

[SYSTEM_OPERATION_MATRIX_R3.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/SYSTEM_OPERATION_MATRIX_R3.md) and [SYSTEM_OPERATION_MATRIX_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/SYSTEM_OPERATION_MATRIX_R2.json) classify every retained 15 worker, 11 cron, 12 helper and 51 administrative candidate, plus 8 explicit control edges and 9 new ordinary Session route controls (106 entries). The original heuristic inventory omitted the legacy Session administrative surface; R1 demonstrated that gap. All89 original identities remain, and the bounded follow-up explicitly covers the Session routes. The matrix is not a guarantee every arbitrary ordinary adapter is automatically safe. Exact baseline identities/source and current hashes are retained. **Approved SYSTEM/global/emergency operations: none.**

Project generation, vector sync, integration sync, project purge, telemetry flush and heartbeat execution terminate with UnrecoverableError before protected effects. Global discovery, billing export, OAuth refresh and revision pruning refuse. Purge admin and 2FA population administration return unavailable before lookup/mutation. Scheduled reports, triage, notification/snooze/webhook persistence require ordinary context and cannot globalize when run detached. These paths are operationally unavailable until bounded job/system authority is separately approved; some existing retry/log behavior remains and is recorded in the matrix. Alert/email/ClickHouse diagnostic delivery confers no database authority. Historical placeholder digest/briefing feature behavior remains later-owner debt, without real tenant discovery. The create-admin CLI now cannot create an unscoped identity.

## M. C1.3 required PostgreSQL audit

The focused RequiredAuditPort reuses audit_logs and its module. Tenant intent requires actor/action/tenant/typed target/reason/expiry/stable operation UUID/input digest. Current actor and target ownership are validated; no arbitrary reason/body/secrets are stored. Existing business authorization remains the caller's responsibility; this acceptance contract does not elevate an actor. It supports only tenant Project/Issue/Comment/Attachment targets. SYSTEM/cross-tenant grants are unavailable.

`saveWithRequiredAudit` accepts and mutates on the same active DataSource transaction/connection. `findOneWithRequiredAudit` awaits committed read acceptance before current-owner lookup/release. Required receipt status represents authorization acceptance, not completed response/stream/provider execution. Optional diagnostic adapters cannot satisfy this port.

## N. Read-before-release evidence

D19-04 observes committed audit acceptance from an independent PostgreSQL connection before protected release. D19-05 actual INSERT refusal and D19-06 offline authority release no protected result. Read target and expiry are checked again after acceptance. No streaming production privilege route or external delivery exactly-once claim was invented.

## O. Mutation and failure evidence

D19-01 commits held acceptance and mutation together; D19-02 rollback removes both; D19-03 actual audit INSERT ACL refusal prevents mutation. D19-16 overlaps two non-owner transactions during the same real audit outage: both return unavailable, neither tenant mutation nor acceptance commits. Owner-only fixed-table ACL changes are restored in finally; ordinary probes stay on the non-owner role.

## P. Retry/replay identity

Existing audit UUID primary key plus canonical binding metadata and advisory transaction locking serialize operation identity. Identical replay returns current authorized state without repeating mutation; actor/action/input/tenant/target conflicts reject. Real concurrent duplicates/conflicts use different PG PIDs. D19-15 drops the real PostgreSQL COMMIT acknowledgement through an owned wire proxy: first caller gets503/unknown, committed state/receipt are authoritative, and retry reconciles before any repeat even after a subsequent ordinary mutation. No exactly-once external-effect guarantee.

## Q. Retention and readers

Required records use expiresAt=NULL/isRetained=TRUE. Cleanup cannot delete them and cannot change foreign records; D19-13 proves this against expired ordinary records. The hold is interim, not a fabricated permanent legal retention term. Production audit-reader, retention, recovery and emergency policies remain unresolved. Ordinary tenant readers are scoped; no SYSTEM reader is implemented.

## R. Migration

No forward migration is necessary for the bounded approved tenant-only receipt: existing non-null organization, UUID primary identity and metadata suffice. No SYSTEM discovery is individually authorized, so no imaginary organization, nullable/global scope backfill or new enum is added. Accepted PreDeploymentBaseline1791072000000 and package lock are unchanged. Official E1 migration:run passed on the fresh owned PG fixture; [official-migration.log](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/official-migration.log), [APP_ROLE_PROOF.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/APP_ROLE_PROOF.json) and [ROLE_BOOTSTRAP.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/ROLE_BOOTSTRAP.json) retain schema/role evidence. synchronize/migrationsRun/dropSchema=false; no RLS policies. Conditional C1 forward-MIG upgrade/failure/restore gates are not applicable and are not claimed executed. E1 qualification is retained rather than reopened.

## S. Q / UNIT / DISC

Node22.23.2/npm10.9.8, fresh unchanged-lock npm ci (install-r3.log). Non-mutating lint (including configured architecture restrictions), build, production and all-source typechecks, discovery and three CJS syntax checks all exit0 on closure-r19. The only later CJS User-import correction is separately syntax-checked on closure-r20 (final-syntax-r1.log). Lint retains 5 baseline warnings/zero errors. No separate architecture-check script exists; configured ESLint restrictions are the boundary gate.

| Gate | Exact command in snapshot | Exit | Actual execution |
|---|---|---:|---|
| Q | npm run lint; npm run build; npm run typecheck; npm run typecheck:all | 0 each | [final-quality-r7.log](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/final-quality-r7.log) |
| DISC | npm run test:discovery | 0 | 133 UNIT /2 composition /6 INT /6 E2E owners |
| UNIT | npm test -- --runInBand --json --outputFile=…/final-unit-r5.json | 0 | 133/133 suites;882/882 bodies;0 skipped |
| Composition | npm run test:composition -- --runInBand --outputFile=…/composition-r5.json | 0 | 2/2 suites;7/7 bodies;0 skipped |
| Scripts | node --check test/harness/tenant-boundaries.cjs; tenant-audit-boundaries.cjs; tenant-persistence-boundaries.cjs | 0 each | Actual full paths/argv in ledger |

[COMMANDS.jsonl](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/COMMANDS.jsonl) records exact expanded argv/cwd/exit/log for every run. [GATES_FINAL_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/GATES_FINAL_R2.json) aggregates natural exit and owning-suite body counts. [UNIT_IDENTITY_RETENTION_FINAL_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/UNIT_IDENTITY_RETENTION_FINAL_R2.json) uses multiplicities: all 873 accepted UNIT bodies retained (870 exact +3 stronger boundary-aware replacements),9 new; no deletion/skip. The earlier set-based retention draft collapsed 2 duplicate names and is superseded, not hidden. Historical integration bypass positives intentionally became owner-required refusal negatives; other seven original tenant bodies remain.

Full UNIT/Q ran closure-r19. Full INT/E2E/CONC/composition run closure-r20. [SNAPSHOT_INPUT_PARITY_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/SNAPSHOT_INPUT_PARITY_R2.json) proves the sole difference is the new CJS probe's missing User import, corrected after actual setup failure; production, UNIT, TypeScript integration, config and dependencies are identical. The corrected CJS syntax check and full 115-body INT pass. All 1255 checkout/commit hashes equal closure-r20 in [CANDIDATE_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/CANDIDATE_R2.json). No test was forced to exit. Intermediate failures remain in the ledger. The final broad E2E run emitted the one-second Jest open-handle warning and then exited naturally1; PROCESS_TEARDOWN_FINAL.json confirms all 93 recorded author/reviewer/API-child host PIDs and their groups absent after executable review checks. RESOURCE_TEARDOWN_FINAL.json confirms the owned fixture containers/network/volumes absent and both loopback ports refused.

Exact post-finding command ledger: [FINAL_COMMANDS_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/FINAL_COMMANDS_R2.json). Each command below ran under the source-only synthetic runner; the ledger retains the precise cwd, argv, exit and log.

final-unit-r5; cwd /private/tmp/zenith-c1-implementation/closure-r19/backend; exit 0.

```sh
npm test -- --runInBand --json --outputFile=/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/final-unit-r5.json
```

final-quality-r7; cwd /private/tmp/zenith-c1-implementation/closure-r19/backend; exit 0.

```sh
python3 -c 'import subprocess,sys; cmds=[["npm","run","lint"],["npm","run","build"],["npm","run","typecheck"],["npm","run","typecheck:all"],["npm","run","test:discovery"],["node","--check","test/harness/tenant-boundaries.cjs"],["node","--check","test/harness/tenant-audit-boundaries.cjs"],["node","--check","test/harness/tenant-persistence-boundaries.cjs"]]; codes=[subprocess.run(c).returncode for c in cmds]; print(codes);sys.exit(any(codes))'
```

non-owner-integration-r10; cwd /private/tmp/zenith-c1-implementation/closure-r20/backend; exit 0.

```sh
npm run test:integration -- --runInBand --outputFile=/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/integration-r10.json
```

final-syntax-r1; cwd /private/tmp/zenith-c1-implementation/closure-r20/backend; exit 0.

```sh
node --check test/harness/tenant-persistence-boundaries.cjs
```

final-composition-r5; cwd /private/tmp/zenith-c1-implementation/closure-r20/backend; exit 0.

```sh
npm run test:composition -- --runInBand --outputFile=/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/composition-r5.json
```

non-owner-e2e-r10; cwd /private/tmp/zenith-c1-implementation/closure-r20/backend; exit 1.

```sh
npm run test:e2e -- --runInBand --outputFile=/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/e2e-r10.json
```

non-owner-conc-final-r2; cwd /private/tmp/zenith-c1-implementation/closure-r20/backend; exit 0.

```sh
python3 /Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/CONC_RUN_R2.py
```

## T. INT / SEC / CONC

Owned project `zenith-continuation-c1-r1-245b1b0b732c`: PostgreSQL17.11/vector0.8.7 on127.0.0.1:53845, Redis7.4.11 on127.0.0.1:53844, synthetic credentials, accepted official migration, no valuable/shared data. Ordinary role zenith_c1_app: NOSUPERUSER/NOBYPASSRLS/NOCREATEROLE/NOCREATEDB/NOINHERIT, no role membership, owns0 of84 tables. Fixture owner migrates/bootstrap/fixed fault ACL only. [DEPENDENCIES.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/DEPENDENCIES.json) / [APP_ROLE_PROOF.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/APP_ROLE_PROOF.json) retain topology.

`npm run test:integration -- --runInBand --outputFile=…/integration-r10.json`: exit0,6 suites,115 started/executed/passed bodies,0 skipped. Breakdown: legacy 9 + security-store 4 + admission-shared 9 + original 45 + required-audit 16 + persistence 32 =115. Underlying raw child harness repeats the original 45 for additional suite setup; do not conflate these duplicates with unique new probes. Unique C1 raw cases are45+16+32=93; raw final artifacts retain every SQL/after-state.

CONC_FINAL executes the complete 93-case raw harness three times:279/279 PASS, each with actual independent PostgreSQL connections/overlap. Within each run original C01 has three barrier overlaps; D19-09/-10 duplicates/conflicts, D19-16 simultaneous acceptance outage and C1P-18 ownership-transfer lock repeat. [CONC_FINAL_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/CONC_FINAL_R2.json) contains exact argv, exit, PIDs/observations/SQL and raw paths. No Promise.all-only concurrency claim or mocked persistence/auth.

## U. Actual HTTP/WebSocket and broader E2E

`npm run test:e2e -- --runInBand --outputFile=…/e2e-r10.json`: exit1;6 started suites,85 executed bodies,83 PASS/2 FAIL/0 skipped. New tenant-context suite 10/10 passes: actual global JWT/tenant wiring, A/admin positives, valid A/admin foreign denial, missing identity, actual CSRF/foreign password preservation, same-tenant/foreign socket board behavior and authoritative room state. Three new Session HTTP bodies prove current-tenant directory/statistics, foreign lock403 with unchanged complete B row and own lock200, and cleanup affecting only owned expired sessions. SESSION_HTTP_OUTCOMES.jsonl retains actual responses/rows; native repetitions retain SESSION_FIX_STATES.json and SQL. B2/B3 actual application suites pass. These are real AppModule/global guards/interceptors/filter/repositories, not controller stubs.

Unchanged later-owner failures: OAuth authorization redirect expects302 but returns500 (D1); integration creation exposes encrypted credential field (D2). Their exact names/messages are in [e2e-r10.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/e2e-r10.json). No C1 failure is excused by them. Earlier C1 test cookie/required DTO fixture failures are preserved and corrected; the final body reaches404 tenant denial with valid admin and CSRF state, foreign row unchanged.

## V. Preserved B1/B2/B3 controls

SAML containment UNIT passes through registered production modules. Token/login pre-tenant identity uses existing AuthUserRepository; ordinary directory/password mutation stays protected. Current credential epoch, sessions, CSRF, key-owner/project/issue binding, password concurrent CAS, replay, Redis durable revocation/rate/ACL/disconnect/recovery and configured proxy controls retain their accepted assertions. Mandatory factory DI fixtures were updated rather than bypassing guards or weakening negative assertions. Actual E2E owner-only table ACL faults preserve application non-owner isolation. Distinct synthetic scenario IPs/fresh run key prefixes prevent unrelated scenarios sharing an hourly allowance; configured actual limiter/state remains intact.

Focused review also observes a pre-existing Session API compatibility limit: SessionCommand generates hex IDs while administrative ID routes use ParseUUIDPipe. Valid UUID administration positives and supplemental hex-ID credential admission do not certify the complete create-to-lock journey. C1 changes neither ID generation nor the transport pipe; this separate compatibility debt remains explicit.

B3 IP emergency admission does not grant tenant bypass. Heartbeat job execution remains unavailable pending separate authority despite valid admission. No accepted prior security history was rewritten.

## W. Scope and metadata hygiene

Full added-line self-check: [SELF_REVIEW_FLAGS_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/SELF_REVIEW_FLAGS_R3.json) has no new production any/as-any, ts-ignore/nocheck, eslint-disable, placeholder/TODO, skipped/only test, forceExit/passWithNoTests or destructive schema enablement. Retained historical exceptions are qualified in the operation/caller records. Existing code/comments are current-state evidence, not target architecture certification.

All local commit author/committer metadata uses Kutubuddin-Rasel <raselvai257@gmail.com>, neutral technical subjects and no attribution trailers. C2/C3/C4/D1/D2, provider delivery guarantees, remote CI, production ingress/role/RLS and deployment are not implemented. No provider request or valuable/shared environment was used.

## X. Independent review

The one fresh independent read-only reviewer inspected the complete original executable `82fdda6` and all 24 owner categories, independently reran 90 native PG cases, and reproduced actual authenticated A-admin HTTP disclosure/CSRF lock of B sessions plus direct missing/A-context reads. [INDEPENDENT_REVIEW_R1.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/INDEPENDENT_REVIEW_R1.md) verdict: **FIX REQUIRED BEFORE ACCEPTANCE**, one P1 F1 Session persistence root-boundary finding; no other material finding. It qualified the original finite coverage/inventory and did not certify the author summary.

The bounded correction is commit `ad0c9279cf24226b67b78b85e134fed94736404a` with eight predeclared paths. [INDEPENDENT_REVIEW_FOLLOWUP_R1.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/INDEPENDENT_REVIEW_FOLLOWUP_R1.md), SHA256 `7641c8be1225fbd4e963c8606610056bb446ba0c6a107894ed68c384024336b9`, verdict: **SAFE TO ACCEPT AS P0-C1 DONE/BLOCKED**; F1 is closed. The same independent read-only reviewer inspected the bounded diff/callers and independently executed 16 actual App/PG Session/B2 observation groups with 209 SQL records, natural exit0. Foreign read/count/lock/cleanup, complete B preservation, direct missing/foreign/create/reparent/bulk/current-owner tests, valid/suspended/expired/locked/foreign/generation admission and captured scope revocation after 200/401 pass. It separately inspected the author's final gates rather than claiming to rerun them. The original full 24-category R1 applies to unchanged boundaries. No second broad reviewer/audit cycle or VERIFIED claim.

Reviewer independently reconciled 370/372 pre-review indexed entries exact. Two historical failed-run logs appended child output when owned orphan npm groups were terminated. [HISTORICAL_LOG_CLEANUP_HASH_RECEIPT.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/HISTORICAL_LOG_CLEANUP_HASH_RECEIPT.json) preserves original/current hashes and cause; original index and final gate hashes remain intact. Those failed runs are not presented as immutable passing gates.

## Y. Git and cleanup

Initial executable commit `82fdda6ab00a6a49f8975b0c2089fe40f1455a73`: fix(tenant): enforce scoped ownership and required audit. Corrected executable commit `ad0c9279cf24226b67b78b85e134fed94736404a`: fix(tenant): scope legacy session administration. Current backend `ba8b5558e0dc171ae7698e907ef6f13c36296388`; source `35819f15043972efd961d7b46b15fa2a4c503ec6`. Both commits use the configured human author/committer and neutral subjects. Branch remains unmerged with unchanged main/base `395d9d12ee92fdfee88425ef5c426ebd1851c9c4`. The reviewed backend is unchanged by the final documentation-only commit. [FINAL_STATE.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/FINAL_STATE.json) records exact final documentation HEAD, human commit metadata, clean worktree, unchanged main/merge-base and backend/source equality. This checked-in file links the external receipt because a commit cannot contain its own hash. [Final complete A–Z handoff](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/FINAL_A_Z_REPORT.md) includes that final HEAD explicitly. [TEARDOWN.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/TEARDOWN.json), [RESOURCE_TEARDOWN_FINAL.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/RESOURCE_TEARDOWN_FINAL.json) and [PROCESS_TEARDOWN_FINAL.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/PROCESS_TEARDOWN_FINAL.json) prove owned containers/network/volumes and 93 recorded host PIDs/groups absent; both fixture ports refuse. Original failed r4/r7 orphan groups alone were terminated; no final successful gate or reviewer run was forced. Immutable source snapshots/evidence are retained. No push or deploy.

## Z. Milestone status and next action

**P0-C1 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** C1.1/C1.2/C1.3 bounded implementation, original 45 dispositions, full affected local gates, one independent full review, bounded F1 correction/follow-up, owned teardown and local documentation handoff are complete. The exact accepted executable is ad0c927; the final documentation HEAD retains its backend. Never VERIFIED. Production retention/readers/recovery/system allowlists/rollout, remote CI, global ingress and C2 database enforcement remain open; unchanged D1/D2, unavailable unapproved jobs and existing Session ID compatibility remain explicitly qualified.

Single next recommended action: obtain a separately authorized C2 database-RLS preparation contract. Do not implement C2 or enable a shared/production environment from these local C1 results.

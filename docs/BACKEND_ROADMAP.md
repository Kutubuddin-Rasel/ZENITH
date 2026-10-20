# ZENITH Backend Completion Roadmap

This is the persistent execution record for completing the ZENITH backend.

It is intentionally evidence-driven.

---

## 1. Status meanings

- `NOT STARTED` — no verified implementation work begun.
- `IN PROGRESS` — actively being implemented/refactored.
- `BLOCKED` — verification prevented by a named blocker.
- `DONE` — implementation believed complete; full verification not yet complete.
- `VERIFIED` — definition of done passed with evidence.

`DONE != VERIFIED`.

Do not mark a milestone `VERIFIED` based only on code review.

### P0-D3 implementation and acceptance (2026-10-20)

**P0-D3 DONE/BLOCKED — INDEPENDENTLY ACCEPTED**.

Branch `p0-d3-secure-file-content` starts at accepted D2 documentation/main
`c6d1269be039eca0aafa6f64decb8e076f556a3f`. Startup repeated exact predecessor
ancestry/trees, five documentation-only changes, fresh fetch and writer/lock checks.
D2 integration was a verified no-op; no merge occurred. Main and the D2 branch
remain unchanged. No push, D3 main integration, deployment or real-data operation.
Earlier dated milestone entries remain historical.

D3.1/D3.2 use the owner-selected safe containment: D-15 approves no production
formats/scanner/public avatars. Production attachment content policy, avatar and
both release write paths stay unavailable before staging/provider effects. No
unusable public URL is returned. Positive pipeline evidence uses only an explicit
synthetic ASCII fixture policy bound by the test harness, with real authorization,
validation, scanner transport, storage and transactions.

The authorized command captures context/bytes, validates/scans the same bounded
snapshot and repeats current target authority before association. Project contexts
cannot redirect associations through parentId or caller mutation. Only explicit
well-formed CLEAN passes; disabled/malformed/error/timeout/unavailable/unsupported
or cancelled scans reject, retaining the real 30s ceiling. Intake bounds attachment
10 MiB and registered CSV 5 MiB, file/count/field/part/header limits. CSV source is
never stored/served; the duplicate controller remains unregistered.

Strict server keys, exclusive local writes and verified no-follow regular-file
captures protect storage. Metadata/history commit precedes ordinary publication;
failure compensates scoped private bytes. Failed reclamation emits a separate
fixed/hashed recovery receipt and leaves inaccessible residue requiring scoped
recovery. Download validates/scans old files, rechecks current authority, streams
the accepted snapshot without path reopening and uses safe private attachment
headers. Public maps/model safeguards omit keys/paths/capabilities/relations.
Anonymous uploads and remote attachment downloads stay unavailable. No schema,
sweeper, signed-link authority, provider selection or report-storage change.

| Final author gate | Result |
|---|---|
| Q/boundaries | lint/build/both typechecks/discovery exit 0; six inherited warnings |
| UNIT | 157 suites / 1,135 passed; all 1,095 D2 identities retained |
| Composition | 2 suites / 7 passed; all 7 retained |
| INT/STORE/CONC | 13 suites / 320 passed; all 296 retained; ordinary non-owner PG17, Redis, filesystem, scanner protocol and owned private S3-compatible SDK fixture |
| Broader E2E/SEC | 13 suites / 204 passed; all 188 retained; actual guards/filters/serializers; C4 positive bytes and revocation retained |
| Catalogs |All sections equal baseline; 84 tables / 79 RLS / 316 exact policies / 330 grants / 16 helpers / 2 migrations; E1/C2 history unchanged |

All 1,586 accepted D2 identities (including inherited 1,491) remain in 1,666 passing
cases, without final skips, setup/runtime failures or forceExit. Source inputs,
failed attempts and separate HTTP/output versus DB/storage after-state remain.
Actual baseline historical script release, inherited sanitizer crash, real
history/deletion defects and direct-call project redirection were reproduced
before bounded correction. Earlier failed attempts never count as security denials. Independent candidate
`9c625fd83f3aa4388ab79ae412ceb6d37db80915` was rejected only for echoing a
request-supplied private upload key in Pino/error paths. The retained original
probe and failing regression precede a bounded shared-helper redaction correction;
six URL variants plus actual HTTP/Pino assertions protect the fix.

Executable `344d2665bcaf67d164a1335b8a2f38673892f20e`; backend `2b9fcb82326826cb97c8c0e45e1026bb168d2877`;
source `4807f92b4b9092282eff9d17b80fd79c49aad1f1`. Human configured attribution, exact 50-path manifest,
immutable gate inputs and identity retention are recorded in the
[A–Z report](plans/2026-10-20-d3-acceptance.md) and
[bounded design](plans/2026-10-20-d3-safe-content.md). Documentation is separate
and retains these exact backend/source trees.

The one fresh reviewer independently covered all 37 categories/all 14 mandatory
scenarios, retained the initial F1 rejection, and accepted the bounded correction
in the SAME context: **SAFE TO ACCEPT AS P0-D3 DONE/BLOCKED**. Original full
independent UNIT/29 adversarial groups/live catalog and corrected unchanged native
F1 regression/two affected suites/17 URL checks support the source-bound author
gates; no second independent full INT/E2E rerun is claimed. Its final same-context
delivery review is paired with the documentation HEAD in the external delivery
receipt.

Scoped teardown proves zero app PG/Redis clients, all 91 author child PIDs absent,
four exact containers/two networks removed and eight fixture ports refusing;
three unrelated Kori services are preserved. Reviewer closure/canary receipts remain.
The S3 process had already exited across interruption without a natural-close
receipt; current PID/port closure and exact owned residual reclamation are proved
without inventing its prior signal. Source/dependency inputs and evidence remain
for replay. See the report's review/teardown links and delivery receipt.

Residual debt: D-15/production format/scanner/public-avatar approval; malware
efficacy/capacity/operations; S3/Cloudinary/CDN/conditional-write/signed capability
qualification; unsupported remote attachment delivery; full orphan retention;
D-02 SAML, D-14 AI consent/provider approval, D-17/F4 business delivery, D-19
operating policy, D-24 production infrastructure/real keys/data, SYSTEM/global
workers, broader Session-ID compatibility, inherited invitation admission, F1 and
later milestones, remote CI/deployment. Existing C2 shared-credential arbitrary-SQL
limit remains. This is never VERIFIED or full production readiness.

Next action: owner review of the exact D3 branch/report. Main integration, push,
deployment and subsequent milestones require separate instruction; enabling
production content/scanning/public avatars requires the unresolved D-15 decisions.

### P0-D2 implementation and acceptance (2026-10-19)

**P0-D2 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.**

Branch `p0-d2-secret-protection` starts at accepted D1 documentation/main HEAD
`5546e358db307b8c8bf7a79257127b718ab131cd`. Main stays unchanged there. No push,
main integration, deployment, real provider qualification or real key/data operation
occurred. Dated prior entries remain historical.

D2 omits public integration `authConfig` and maps nested metadata, health/log/alert,
webhook, user and invitation views. Model JSON/class-transformer and registered
nested/spread response defenses support those owning maps. Authorized internal
credential reads remain usable; omitted private/operational fields survive ordinary
UI saves. Supported fields encrypt on write, decrypt before provider use, and never
fall back to stored bytes. Refresh health writes cannot restore stale credentials;
D1 installation updates stay metadata-only. SAML remains unavailable with untouched
private storage and no repository wiring.

Both AES-GCM formats and supported current/retired/unversioned reads are preserved.
Full key/version/retired validation rejects unsafe configuration. Missing master
configuration outside production disables dependent crypto while unrelated login
works; production refuses startup. There is no ephemeral master key. Fixed safe
errors, request/audit/SQL/retry/CSRF diagnostics, exporter projections and route-template
metrics exclude credential-bearing raw data. Permitted email queue links encrypt;
consumer-local decryption and fixed failed-job diagnostics preserve retries.

| Final author gate | Result |
|---|---|
| Q / boundary rules | lint/build/both typechecks/discovery exit 0; six inherited warnings |
| UNIT |155 suites /1095 passed; all 1,024 inherited identities retained |
| Composition |2 suites /7 passed; all 7 retained |
| INT |12 suites /296 passed on ordinary non-owner PG17/Redis; all 288 retained |
| Broader E2E |10 suites /188 passed; all 172 inherited retained, original D2 identity unchanged |
| MIG |Synthetic accepted-old/new ciphertext dump/restore; retained current/retired/unversioned reads; wrong/missing/tamper/unknown rejected |
| E1/C2 parity |84 tables /79 RLS /316 exact policies /330 grants /16 helpers /2 migrations unchanged in source and restore |

All 1,491 inherited identities remain with no skips, setup/runtime failures in final
gates or forceExit. Early failed attempts, external temporary-artifact loss and
recovered hash-matched baseline inputs remain explicit in the evidence. The
inherited public invitation lookup 404 is a pre-tenant C2 admission gap, not a D2
security denial; current scoped readers are positively tested.

The first independent executable was rejected for two credential log leaks,
destructive hidden-config saves and loss of D1's stable error code. Its commit
`64f34448e0b847eda217db5c3a1e3b119be2cc5f`, four failing HTTP regressions and
rejection remain intact. Predeclared bounded corrections fix all four; the SAME
fresh accountable context accepts the corrected executable after 26 fresh probe
groups, an independent 155/1095 full UNIT run, actual missing-master/wrong-key
application checks and exact source/catalog/identity verification. It inspects
source-bound author INT/E2E/MIG/Q evidence, without claiming independent reruns
of those full gates. Final same-context delivery review checks category 30 and
documentation parity. Exact owned teardown closes all 105 recorded child PIDs,
removes two containers/one network, refuses all four current/old fixture ports
and preserves the three unrelated running/healthy containers and recovery evidence.

Final executable `efcaae975702ea4f6774b84b8b1e075ef2705de4`; backend `cfa572bc88a7e4776332959aa87a53ca86df552a`;
source `0b400fe24e89fa24ca5b831f7f967dc104107ac7`. Human author/committer attribution and exact gate inputs,
115-path manifest, all 31 review categories, rejected candidate and cleanup/provenance
receipts are linked from the [A–Z report](plans/2026-10-18-d2-acceptance.md) and
[bounded design](plans/2026-10-18-d2-secret-protection.md). Documentation is committed
separately and retains those exact executable trees. This is never VERIFIED.

Residual debt: D-02 federation/trust/provisioning and existing SAML private storage;
D-24 production topology, real keys/data, recovery/rotation and remote CI; D-17/F4
delivery/billing; D-14 provider/AI approval; D-19 operating policy; unapproved
SYSTEM/global processing; broader unified Session-ID compatibility; public invitation
admission; D3 and later milestones. C2's shared-credential arbitrary-SQL tenant-setting
limit remains. No new worker or external-effect authority was granted.

Next action: owner review of the exact D2 branch/report; main integration, push,
deployment and subsequent milestones require separate instruction.

### P0-D1 implementation (2026-10-18)

**P0-D1 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.**

C4 was locally fast-forwarded from accepted C3 to exact documentation HEAD
`d32a2bc9c9a456d4ed391abae327cad30afdf7e1`, after executable/tree/receipt/ancestry
and integration-time remote checks. No new merge commit or accepted history rewrite.
D1 branch `p0-d1-inbound-callback-authenticity` starts there; main remains exact C4.
The dated C4 entry below is historical. No D1 main integration, push or deployment.

D1 replaces absent Express-session OAuth state with opaque finite-TTL strict Redis
one-use receipts and browser proof, preserving B2 credential/session revocation and
current persisted creator authority. Configured destination/provider/operation and
applicable S256 binding are rechecked; only callback routes are public. Real provider
code exchange is isolated behind recording transport in local evidence. Callback
CLS is trusted, bounded and closed/revoked; no SYSTEM or tenant bypass is added.
A fresh independent reviewer found and reproduced a stale full-entity save that
could restore a concurrently disabled installation. The original executable and
FIX REQUIRED receipt remain. Correction locks/rechecks the actual persisted mapping
inside the existing tenant transaction and saves only metadata; the late-write
actual HTTP/SQL regression fails before and denies safely afterward.
GitHub App callback requires a second actual user-authorization proof and an existing
active non-legacy own persisted mapping. New App mapping provisioning is unavailable
pending approved ownership authority. Signed business webhooks and canonical/legacy
billing remain HTTP 501 until tenant/event authority and D-17/F4 acceptance exist.
Original bytes, required secrets, strict signature framing, SDK verification and
safe callback errors are enforced; no reserialized fallback or false connected state.

| Author gate | Final evidence |
|---|---|
| Q | lint/build/production and all-source types/discovery exit 0; six inherited warnings |
| UNIT | 145 suites/1024 passed; all 934 accepted C4 identities retained |
| Composition | 2/7 passed; all 7 retained |
| INT | 10/288 passed on real PG17/Redis; all 256 retained |
| Affected E2E | All 167 bodies in 7 suites within the full registered run pass; all 128 C4 affected retained plus original two OAuth tests |
| Broader E2E | 9/172:171 pass; only unchanged D2 credential-response identity fails; all 135 inherited identities retained |
| SEC/CONC | 69 recorded HTTP/INT cases; real one-use races, revocation barriers, connection loss/recovery, cancellation and tenant after-state |
| E1/C2 parity | 84 tables/79 RLS tables/316 policies/330 grants/16 helpers/2 migrations; exact accepted C4 roles/grants/policy expressions unchanged |

Corrected executable: `29540e197feb9a087c651bf0c80e7f2f8ccd4373`; backend
`324c76997f873d18b9d85a5e2cf2cf9fa9cb4967`; source `804efaf2ec59e308db73065c5a6f2ca1af50acaa`.
The same fresh independent context accepts it after 46 passing independent probes,
including both real SQL lock orderings, and independently passes full UNIT/INT,
lint/all-source types and exact catalog parity. Original rejection and executable
remain preserved. Exact owned teardown removes two containers/one network, refuses
both fixture ports and preserves the three unrelated running containers.

Exact author inputs/commands, original failed attempts, independent probes/verdict,
commit/tree provenance, changed-file manifest and teardown are linked from the
[complete A–Z acceptance](plans/2026-10-14-d1-acceptance.md). No skipped/runtime-error
suite or forceExit. Original D1 302-vs500 failure is corrected; D2 is not hidden.

Residual debt: D2 credentials/errors, D-17 delivery guarantees, D-24 production
and remote CI topology, F4 billing receipts/retries, new installation ownership
provisioning, D-19 operating policy, unapproved SYSTEM/global jobs, broader unified
Session-ID compatibility, D-14/provider enablement and D3/later milestones. C2 still
protects trusted execution; arbitrary SQL with shared application credentials can
change the tenant setting. No production/live-provider qualification is claimed.

Next action: owner authorize a separate exact accepted D1 documentation-HEAD local main fast-forward.
This handoff does not perform that integration or start D2.


### P0-C4 implementation (2026-10-14)

**P0-C4 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.**
Branch `p0-c4-sensitive-visibility` starts at accepted C3 documentation HEAD
`eba415a7a5662a1d119f0192ed1ebbb53986d15f`. Local main remains at that exact C3
commit. No main integration, push, deployment or C5/D1/D2 implementation occurred.
The dated C3 entries below retain their historical state; this section supersedes
their general-cache, search and recipient-visibility qualifications within C4's
bounded surfaces.

The real CommonJS opossum constructor and per-invocation action/fallback are
corrected. Board URL-only controller caching is removed; canonical scoped board
and project projections require current persisted authority before release.
Actual registered AppModule/Redis execution returns three authorized cards and
retains delegated board/card read counts `[1,1]` on the second read, proving a
real warm hit. Current grants, membership and actual cached children are checked;
TTL, failed invalidation and stale repopulation cannot authorize a revoked reader.
Harmless data-cache failure can recompute only with available authoritative access.

PostgreSQL search scopes rows and counts before pagination and rechecks prepared
results; unrestricted result-cache replay is removed. Reports use live scoped
aggregates and repeat every required reader/export grant after preparation.
Prepared sprint and epic IDs survive internal shaping and are revalidated against
their actual persisted project at release. Granted project forecast/ROI remains
available; undefined personnel/team/global readers are contained. Private report
and local attachment streams are checked before protected bytes. Anonymous
`/uploads` access is removed; public avatar policy and old external signed URLs
remain qualified.

Typed document/segment resolution reuses C3's actual-parent/current-permission
primitive. All unapproved private AI/RAG/provider entry points remain explicitly
unavailable under unresolved D-14, with configured synthetic credentials and zero
provider attempts. This is accepted containment, not completed generation.
Notification selection, staging, prepared output, actual socket release, inbox and
cursors use current recipient/resource/subscription authority. Real delayed
BullMQ replay after revocation attempts no protected adapter. Unbound deletion
frames are unavailable while database cleanup persists. Existing watcher events
remain unconsumed; no external delivery or exactly-once guarantee is claimed.
Private SYSTEM/background email/webhook/digest/snooze dispatch remains unavailable.

[Bounded design](plans/2026-10-11-c4-sensitive-visibility.md) and
[complete A–Z acceptance/debt record](plans/2026-10-11-c4-acceptance.md) link the
freeze, pre-edit addenda 2–12, original failures and exact command/exit receipts.
All final author gates use the same immutable `author-r33` inputs:

| Gate | Result |
|---|---|
| Non-mutating lint, build, both typechecks, discovery | All exit 0; six lint warnings, zero errors |
| UNIT | 141 suites / 934 passed; all 913 C3 identities retained |
| Composition | 2 suites / 7 passed; all 7 retained |
| Real integration | 9 suites / 256 passed; all 215 C3 identities retained |
| Affected AppModule E2E | 5 suites / 128 passed; all 116 C3 identities retained |
| Broader backend E2E | 133/135 passed; only unchanged D1/D2 fail; all 123 C3 identities retained |

No pending/skipped identities. The focused matrix has 14 inventoried surfaces,
142 actual direct operation/counter/order records and 28 actual HTTP responses;
this does not certify all registered routes. Final read-only catalog parity
preserves 84 tables,79 RLS tables,316 exact policies,330 runtime grants,16 helpers,
two migrations and separated non-owner runtime/migration identities. No package,
lockfile, migration, canonical default grants or SYSTEM authority changes.
An incomplete temporary dependency artifact was preserved and restored by an
exact locked offline install; all final gates use that validated artifact.
One earlier all-body-pass INT run failed on unchanged C3's hourly
AccessRuleCleanupService missing-tenant exception; the failure remains evidence
and operational debt, with no scheduler suppression.

The one fresh independent context rejected the initial executable and reproduced
four material defects: prepared-export reader-grant revocation, hidden notification
deletion metadata, automatic prepared-sprint transfer and prepared-epic transfer.
Bounded corrections retain every original failure/assertion and all prior commits.
Final executable `f486e01f2d3c8c55388f5309322d654c335e327d` has backend tree
`a369e69e25ebc3a0fd616f7ab73966502fc930ef` and production-source tree
`8f873d71bb55cc9b50aeacba9f3098dda0bd4a2a`; all 1,290 immutable inputs match.
That SAME context independently passed all original probes (4 suites / 8 test
identities / 14 underlying cases), full INT 256/256 and affected E2E 128/128,
pristine lint, all-source types, source/catalog parity and identity retention.
Verdict: **SAFE TO ACCEPT AS P0-C4 DONE/BLOCKED**.
[Independent R4 acceptance](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/C4_INDEPENDENT_SECURITY_ACCEPTANCE_R4.md)

Final teardown closes application PG/Redis clients, leaves all 123 recorded host
child PIDs absent, removes only the exact two owned fixture containers and their
empty labeled network, and verifies both loopback ports refuse connections.
Three unrelated running containers, evidence and backups remain.
[FINAL_TEARDOWN_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FINAL_TEARDOWN_R34.json)
The final documentation commit preserves both reviewed executable trees and human
author/committer metadata; final Git and category-30 receipts are linked in the
A–Z record.

C2's shared-credential arbitrary-SQL tenant-setting limit remains. D-14/P5,
D-19 operations, D-24, production credentials/topology/TLS/pooler/failover,
remote CI/deployment, unapproved global jobs, Session-ID compatibility, D1/D2,
undefined readers, old capabilities, duplicate module registrations and C5/later
remain open. Next action: obtain explicit owner authorization for local
fast-forward integration of the exact documentation-complete C4 HEAD. Stop here.

### P0-C3 implementation (2026-10-10)

**P0-C3 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.**
Branch `p0-c3-target-authorization` starts at accepted/published C2
`d1e5af0adcc92a7681b1ba77cc4333384aa622b4`; main is unchanged. No push,
deployment, mainline integration, VERIFIED claim or C4/D1/D2 implementation.

D-03 is directly owner-approved: current actual-project membership plus persisted
`projects:settings` for GET/PATCH; canonical ProjectLead has the default grant,
custom roles need it explicitly, and administrator labels give no override.
D-04 is unresolved; authorized compliance returns501 `COMPLIANCE_UNAVAILABLE`
without fabricated values. Accepted D-19 Session receipts use current persisted
same-tenant admin and actual targets, transactionally accepted before mutation or
protected data release. No SYSTEM/global/emergency grant is approved or restored.

Typed persisted targets, explicit route/action contracts and current membership,
role hierarchy and grants protect the frozen HTTP and non-HTTP entry points.
Redis snapshots do not replace PG authority; strict security-cache corruption,
outage and failed acknowledgements fail 503. Policy GET inserts 0 rows; supplied-field
PATCH uses atomic scoped upsert and trusted actor stamping. Disjoint PATCH cannot
undo another committed setting. A postcommit DEL failure may leave the stronger PG
policy committed while returning503; fresh policy reads use current PG.

All four project analytics queries authorize actual project/sprint before cache
access. Suggestion reads/create/review bind their persisted issue; collection and
aggregate statistics are HTTP 403/direct 501 pending C4 visibility. GitHub project
mappings authorize projects:view/update and serialize writes on the scoped active
Integration parent with the same transaction; an A1 claim cannot remap an A2 row.
Template project bootstrap is501 until all seeding shares one transaction; plain
fresh project+canonical lead membership is atomic. Nested Board PATCH columns are
403; typed column commands remain available. Unapproved organization-role writes,
global analytics and placeholder automation remain unavailable. Default seeds do
not grant every declared feature permission; provisioning remains product debt.
The project-policy guard is unmounted; universal policy enforcement is not claimed.

[Definition of Ready](plans/2026-10-10-c3-target-authorization.md) and
[full A–Z record](plans/2026-10-10-c3-acceptance.md) link the original freeze,
numbered pre-edit addenda, actual guard/caller graph and append-only failure evidence.
Final author gates: official lint0 (five inherited warnings), build0, typecheck0,
all-source typecheck0, discovery0; UNIT 136 suites/913 passed, all 894 inherited
instances retained; INT 8/215, all 130 retained; affected E2E 4/116, all 78 retained;
composition 2/7. Broader E2E 121/123 has only unchanged D1 OAuth redirect and D2
credential response failures. No skips. Five real overlap groups
cover membership revocation, independent stale-grant repopulation and policy-cache
repopulation; disjoint policy PATCH uses an actual AppModule scheduling barrier before
the delegated database write, while competing mappings prove physical PG Lock waits
and the known Integration-row blocker. These barrier methods are distinct. Concurrent
first PATCH also preserves one row and both edits; it is not claimed as an additional
physical-barrier proof. Catalog parity retains all 330 app grants,84 tables/79 RLS,
316 policy expressions,16 helpers, separated identities and two migration records.

Initial executable `d955cecc607ccebc808cb0db7a637a53af60c7f9` received fresh
independent verdict FIX REQUIRED BEFORE ACCEPTANCE. F1 disjoint policy PATCH lost
update and F2 same-org analytics disclosure were reproduced. Bounded pre-edit
addenda12–15 corrections are committed in executable
`eff5dfe412c0133d2a852af3124625372825d943`; all 1279 snapshot inputs match it.
That same fresh context independently reran INT 215/215, affected E2E 116/116,
both reviewer-owned F1/F2 probes, lint, all-source types and exact catalog/source
parity. Exact verdict: **SAFE TO ACCEPT AS P0-C3 DONE/BLOCKED**. The original
rejection remains immutable; no additional reviewer was created. [C3_INDEPENDENT_FOCUSED_RECHECK_R2.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/C3_INDEPENDENT_FOCUSED_RECHECK_R2.md)

Final owned teardown removed only the exact two fixture containers and their network.
Both loopback fixture ports refuse connections, all 121 recorded host child PIDs are
absent, subject PG/Redis client counts were zero before removal, and three unrelated
containers remain. Passing gates exited naturally without forceExit. [FINAL_TEARDOWN_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_TEARDOWN_R20.json)

The general data cache logs `opossum_1.default is not a constructor` and degrades
to direct computation. Real Redis warm snapshots and cache call-count tests prove
authorization denies before cache access; successful general-cache hits are not
claimed. This and search/RAG/recipient visibility remain C4 work. Strict required
security/RBAC/policy cache gates pass independently of this general-cache defect.
C2's shared-credential arbitrary-SQL tenant-setting limit remains. Production
credentials/topology/TLS/pooler/failover, remote CI/deployment, D-24, D-19 operating
policy, unapproved jobs, Session-ID compatibility and unchanged D1/D2 remain open.
Historical entries below describe their stated date.

### P0-C2 implementation (2026-10-09)

**P0-C2 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** Owner handoff authorizes bounded
pre-deployment separated roles, trusted transaction-local scope and real RLS.
Local main fast-forwarded to C1 documentation HEAD `f22ce00`; C2 branch is
`codex/p0-c2-database-tenant-enforcement`. C1 remains DONE/BLOCKED, independently
accepted. No push, deployment, SYSTEM restoration or VERIFIED claim.

Forward `TenantRowLevelSecurity1791504000000` protects all 79 tenant-owned/mixed
physical tables among 84 total, with 316 actual command policies, 70 FORCE and
nine narrow owner-helper exceptions. Runtime requires separate credentials,
uses its actual pooled QueryRunner/transaction and rejects unsafe role privileges
or absent/incomplete policies. Owned actual PG17 catalog proves non-owner app
NOSUPERUSER/NOBYPASSRLS, zero memberships, exact table/function grants.

Local gates pass: lint (zero errors/five inherited warnings), build, both typechecks,
discovery, UNIT **135 suites/894 tests** retaining all **882** prior instances,
composition **2/7**, full RLS-enabled INT **7/130** retaining all **115** C1 identities,
SEC **89 groups/3,693 SQL records**, three complete native repetitions **279/279**
and three physical-pool repetitions **45/45**. Affected whole-App HTTP/WS/security
E2E **78/78**; broader suite **83/85**, only unchanged D1/D2. Official fresh fixture
launcher applies E1+C2, grants separated roles, passes composition/full INT and
tears down naturally. Fixture corrections pin copied tsconfig and explicitly
trusted synthetic IPv4 proxy. No assertion weakened to obtain these results.

MIG passes empty baseline upgrade, populated all-table upgrade, exact ledger,
discovery/no-op, deliberate mid-migration fault/complete rollback parity, forward
rerun, preservation of all 162 original rows/constraints, actual pg_dump/restore,
all 79 restored app-role A/B reads and restored no-op. Final 289 rows include only
missing fixed catalogs/ledger additions. Two PostgreSQL-normalized existing CHECK
casts retain every allowed value and reject invalid values; no constraint removal.

[Full A–Z candidate record](plans/2026-10-09-c2-acceptance.md) links role/catalog,
complete 84-table policy/caller matrix, direct SQL, exact command/exits/PIDs,
source hashes and failed iterations. One fresh independent reviewer inspected exact candidate
`525b4465f71a8fc5499cdd4f6818a46fa0ad08d8` and all 27 owner categories: **SAFE TO
ACCEPT AS P0-C2 DONE/BLOCKED**, no material finding. It executed **95/95 fresh
groups**, **3,083 direct + 354 runtime SQL records**, including all 79 tables,
111 foreign-parent refusals, twelve overlapping A/B pairs and restored visibility.
It verified all 542 indexed artifact hashes, all 316 live expressions, source/
identity retention and MIG evidence. Bare-GUC scope is explicitly qualified.
One late unit-test filename declaration is disclosed and accepted as non-blocking.
The same fresh context resumed after a usage-limit interruption; no source changes
or additional reviewer. Owned six containers/three networks removed after review;
backup/evidence preserved. Final documentation HEAD retains exact reviewed backend
`518d6863d99a90e85e7ffea4d8b3f67ebbbc5d5e` and production
`e84eeaf6d910204b21eb7857a827aa202a37df9b`. No self-certification.

Arbitrary SQL with shared runtime credentials can self-assert tenant B and read B;
actual experiment is recorded. The approved claim covers trusted ordinary operations
with omitted/replaced predicates and request setting replacement refusal, not
unforgeable identity or arbitrary-SQL/stolen-credential resistance. D-24, pending
D-19 operational authority/retention policy, production topology/TLS/pooler/failover/
credentials/rollout, remote CI and unchanged D1/D2 remain open. No C3 started.
Historical C1 entries below describe their earlier date.

### P0-C1 implementation (2026-10-09)

**P0-C1 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** Corrected executable
`ad0c9279cf24226b67b78b85e134fed94736404a`, backend
`ba8b5558e0dc171ae7698e907ef6f13c36296388`, production
`35819f15043972efd961d7b46b15fa2a4c503ec6`. Main remains
`395d9d12ee92fdfee88425ef5c426ebd1851c9c4`; no merge/push/deployment.
Exact final documentation HEAD/clean worktree are in the linked A–Z final-state receipt.

D-19: **APPROVED FOR BOUNDED P0-C1 IMPLEMENTATION — PRODUCTION OPERATING POLICY AND ROLLOUT STILL OPEN**.
Ordinary reads/mutations require authenticated tenant scope and current persisted
ownership; constrained query composition and transaction/parent locks protect the
boundary. Direct adapters, JWT/API-key/WS context and warm report caches use it.
Required PostgreSQL audit acceptance shares the mutation connection and commits
before read release; hold/replay/unknown-commit reconciliation are tested. No
individually approved system/emergency grant exists; those operations refuse or
remain unavailable. No migration or C2 RLS.

The one fresh independent full review of `82fdda6` covered all 24 owner categories
and found one P1 legacy Session boundary defect despite 90 native probes passing:
A-admin HTTP disclosed and locked B sessions. Bounded addendum27/commit `ad0c927`
routes Session/User lookup through current persisted tenant ownership, binds
verified JWT scope before supplemental session lookup and preserves B2 checks.
The same reviewer's focused follow-up closes F1: 16 real Session/B2 observation
groups and 209 SQL records pass; no new material C1 finding. Original R1 and
focused final reports remain distinct, with exact reviewed SHA and qualifications.

[Full A–Z record](plans/2026-10-09-c1-acceptance.md) links exact commands, hashes,
all 45 dispositions, scope 187 paths (183 backend+4 docs), and operation matrix 106
entries (all 89 original candidates+8 controls+9 Session routes). The original
heuristic inventory omission and two late path declarations remain disclosed.
Q/build/both typechecks/boundaries/DISC pass; UNIT133/882, composition2/7,
INT6/115 and three 93-case CONC repetitions (279/279) pass. Whole-app E2E executes 85
bodies: 83 pass, only unchanged D1 OAuth/D2 credential response fail; all 10 C1 HTTP/WS
bodies and B2/B3 suites pass. All 873 accepted UNIT bodies retained (870 exact+3
stronger replacements),9 new; zero skips. Historical failed-run logs appended
orphan cleanup output; original index/current hash receipt and final gate hashes
are preserved. The one-second final Jest handle warning ended naturally, and all 93
recorded author/reviewer/API-child host PIDs/groups are absent. Owned disposable
PG/Redis containers/network/volumes are removed; fixture ports refuse connections.

Production retention/readers/recovery/allowlists/rollout, global ingress, remote CI
and database role/RLS qualification remain open. Unapproved jobs remain unavailable.
Existing Session hex-ID generation versus UUID admin-route compatibility remains
separate debt; no claim of complete create-to-lock compatibility. No VERIFIED or
later-milestone implementation. Single recommended next action: obtain a separate
owner-approved C2 database-RLS preparation contract before starting C2.
Historical entries below describe their stated date; the prior D-19 gate is resolved.

### P0-C1 readiness and non-owner characterization (2026-10-08)

**P0-C1 BLOCKED — D-19 DECISION REQUIRED.** Safe preparatory work is complete;
C1.1/C1.2/C1.3 production enforcement is **NOT STARTED — hard gate respected**.
No authoritative D19 owner approval was found. The recommendation below is not
approval, and this record does not mark C1 DONE/VERIFIED.

Local main fast-forwarded from accepted B2 `a010637f5ff1decda5514b868a12c3350638cf20`
to B3 documentation HEAD `395d9d12ee92fdfee88425ef5c426ebd1851c9c4`, with exact
reviewed backend tree `d322511c16bf28f9c3e41e8d26779b80ccd62a00` and production tree
`5edf10ede98ef2d1aa6b1fcf2ee53a76c6f7b0bf`. B3 remains DONE/BLOCKED with independent
technical acceptance complete. Work branch: `codex/p0-c1-tenant-isolation`.
No backend source/test/config/lock/migration changed; no push/deployment.

[Readiness record](plans/2026-10-08-c1-tenant-readiness.md) links the full caller
matrix, privileged operations, real probes and exact owner decision packet.
Source inventory: all 1055 production TS files, 83 entities, 3487 executable
methods, 18086 call sites, 2015 persistence calls and 1743 indexed caller/ancestor
methods; 15 processor classes, 11 crons, 12 system/helper methods and 51
administrative/privilege-check candidates. These are inventory counts, not safety
proof or a global refactor mandate. Only three production consumers construct the
tenant wrapper; direct/common adapters require their own scope boundary.

Owned PostgreSQL **17.11 / vector 0.8.7**, Redis **7.4.11**, unchanged official E1
baseline migration; synchronize/migrationsRun/dropSchema false. Ordinary role
`zenith_c1_app` owns no tables, has no superuser/BYPASSRLS/create-role/create-db or
inherited role membership. Administrator used only for migration/role bootstrap.
Linked A/B users/roles/collaborator/projects/issues/comments/attachments/memberships
and report/audit data exercise actual production repositories and CLS identity.
No RLS policy installed or C2 certification; no HTTP-auth certification inferred
from repository-level tests.

| Readiness check | Actual outcome |
|---|---|
| Source parity | All 1241 backend snapshot/checkout hashes identical; accepted backend/source trees unchanged |
| Final before-fix probes | 43 executed; 13 security PASS / 30 FAIL; zero final setup/harness assertion failures; runner exit 0 is observations, not security acceptance |
| Bound audit writer | 2 real Redis probes fail required-durability expectation: admission adds no PG audit row; ACL-denied write is swallowed and bypass opens |
| CONC | 3 barrier repetitions, two independent overlapping PostgreSQL transactions/PIDs; tenant A/B reads and fresh nested throw cleanup PASS; nested/detached/unpaired bypass defects reproduced |
| Mutation preservation | Foreign writes/deletes reproduced inside rollback-controlled fixture transactions; original B rows/relations restored; actual explicit-org denial rolls back prior A mutation |
| Incidental constraints | Project hard deletes fail 23503 because referenced by issues; this is not tenant authorization. Actual foreign-comment/two-row indirect bulk deletion succeeds before fixture rollback |
| DISC | Fresh exit 0: 132 UNIT owners / 2 composition / 3 INT / 5 E2E; accepted required tenant cases unchanged |
| Phase E Q/UNIT/after-fix gates/review | NOT ENTERED; no fresh full-unit, after-fix security or independent C1 acceptance claim |
| Schema / later scope | No forward migration, RLS, C3/C4/D1/D2 implementation; optional D1 source-only packet only |

Observed read defects include missing scope, replaceable where/orWhere/parameters,
unscoped common/indirect reads, raw manager access and audit aggregates whose
where replaces tenant scope. Payload-only partial-ID/indirect/bulk writes and
soft-delete helpers bypass ownership. Reports' Issue.organizationId predicate
fails **42703** because actual ownership is through Project; it is an availability
defect, not a successful foreign disclosure. Explicit foreign find options are
silently rewritten to the current tenant instead of denied. Existing request SQL
using tenantJoin and legitimate same-tenant/explicit-org-denial cases pass.

Failed R1 DELETE-state harness probes and the initial replay-launch ordering
failure are preserved; corrected final evidence supersedes them without hiding
them. External characterizations are outside the accepted required test gate.
Owned original fixture resources/recorded children were removed; complete replay
and final teardown details are in the append-only evidence package.
The corrected complete launcher also ran on a second fresh owned fixture: the
same 43 cases (13 security PASS / 30 FAIL) plus two bound-audit failures, including
actual TenantRepository access after audit refusal. Both fixtures' containers,
networks, volumes and recorded child PIDs are absent.

D19 packet proposes required PostgreSQL acceptance before protected privileged
reads and atomic mutation+audit commit, truthful scoped system actors, denial on
audit outage and no unaudited emergency mode. Existing audit_logs is reused;
global SYSTEM scope/operation identity may require a bounded reviewed forward
migration after approval. Retention/read access/recovery/replay/emergency values
remain explicit owner questions; no arbitrary policy or new audit platform was
implemented. Current fail-open pipeline does not satisfy the proposed contract.

Evidence directory:
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1/`.
Next action: **owner approve or revise D19_DECISION_PACKET.md**. D18/E1 and B1/B2/B3
contracts remain intact; global D24/CI/later-milestone qualifications remain open.

### P0-B3 bounded admission controls (2026-10-06)

**P0-B3 DONE/BLOCKED — SAFE TO ACCEPT AS P0-B3 DONE/BLOCKED.** Fresh independent
security review accepted final code/test candidate
`3cf288c350bedb35aca0350838b9d4b1d4a3f8b6`, backend subtree
`d322511c16bf28f9c3e41e8d26779b80ccd62a00`. All nineteen review categories were
covered; independently executed 6 UNIT suites/50 bodies passed and all 1241
snapshot/candidate source hashes matched. Native local PG/Redis/HTTP/TWO evidence
was independently inspected author evidence, not a reviewer native rerun.
Owner-authorized B3.1/B3.2/B3.3 implementation and affected gates are complete
locally. This is not VERIFIED. Local main fast-forwarded from accepted
E1 `45475988877a63c2fca50ed81e62f329bfc8d7b7` to accepted B2 documentation-complete
`a010637f5ff1decda5514b868a12c3350638cf20`, retaining backend subtree
`d61ac301f1f58ad012ceeac632a6bdd2cfc32983` from accepted executable
`bb24f5b271ee2dcf95770c133720e0cd6ebea6d4`. B3 branch is
`codex/p0-b3-admission-controls`; configured human identity, no push/deployment.

D-26 is recorded in BACKEND_ARCHITECTURE.md: security-sensitive admission/abuse
state fails closed or explicitly unavailable without unmetered fallback, fake
statistics, or stale local allow after recovery. **D-24 LOCAL B3 FIXTURE APPROVED;
GLOBAL D-24 REMAINS UNRESOLVED.** The approved scope is synthetic loopback
PostgreSQL/Redis/origins and explicit proxy addresses. The frozen source inventory
has 494 declared routes; actual AppModule preview composition has 492 registered
controller methods, without initialized provider factories. Executed actual-app
HTTP tests prove the relevant paths. [Ready inventory and design](plans/2026-10-06-b3-admission-controls.md)
and frozen manifest plus six pre-edit addenda record the bounded caller graph.

Telemetry heartbeat now deliberately accepts API-key identity without a second
JWT, requires existing issues:write scope and current key-owner/organization,
project and issue binding. JWT-only routes retain their existing authority.
Existing CSPRNG, bcrypt, one-time raw display, rotation/expiry and management
contracts remain. Refresh-cookie double-submit now checks configured origin or
Referer independently of CORS; a bearer header cannot bypass that cookie path.
The global stateful CSRF owner and deliberate bearer contract are unchanged.
Native Express proxy trust uses only the explicit TRUSTED_PROXIES address list.

B2 ISecurityStore now owns key/CSRF counters and persisted CSRF state. The
installed global limiter retains its atomic Lua/route/IP/windows with bounded
Redis configuration and rejects unavailable/corrupt state. Its physical keys now
honor the configured Redis prefix/DB; a future qualified rollout may reset the
legacy global allowance for one window. Security access-rule/emergency checks
reread PostgreSQL without local allow caching and enforce approval, expiry, reason
and current scope. AccessControlGuard remains an exported optional capability,
not a globally mounted ordinary-route network ACL. No C1/C2/C3/D1/D2/D19 or general
cache architecture implementation was absorbed.

| Local B3 gate | Actual result |
|---|---|
| Runtime/dependencies | Node 22.23.2 / npm 10.9.8; accepted clean dependency artifact reused; unchanged package/lock; no fresh install claimed |
| Q | Non-mutating lint 0 errors / same 5 inherited warnings; build, production/all-source types and both typecheck scripts exit 0 |
| UNIT | 132 suites / 873 passed bodies; 0 failed/skipped/todo/setup errors. All 855 B2 contracts represented: 852 unchanged identities + 3 explicit owner D-26 strengthened failure assertions; 18 added bodies |
| DISC / composition | 132 UNIT / 2 composition / 3 INT / 5 E2E; composition 2 suites / 7 passed bodies |
| INT | 3 suites / 22 passed bodies, including unchanged 9 tenant and 4 security-store bodies plus 9 real two-process admission cases |
| B3 affected E2E | test/e2e/admission-controls.e2e.spec.ts: 37/37 actual-app bodies pass; no test guard/provider bypass |
| Broader E2E | 5 suites / 75 bodies: 73 passed, 2 unchanged D1/D2 failures; B2 31/31, root 2/2 and B3 37/37 pass; 0 setup/skipped/todo |
| TWO / CONC | Separate API PIDs share migrated PG17/pgvector and Redis7.4; alternating requests consume one 10-request key budget; two keys retain independent buckets; three synchronized 20-request repetitions each admit 10/reject 10 with Redis counter 20 and finite TTL |
| SEC / D-26 | Distinct key, cookie/origin, admin/emergency and proxy negatives; actual disconnect, ACL command denial, bounded Redis pause/timeout, corrupt/no-TTL state and authoritative PostgreSQL error/recovery tested |

Evidence is append-only under
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/b3/`.
FINAL_GATES.json, UNIT_IDENTITY_RETENTION.json, B3_SECURITY_EVIDENCE.json and source
hash manifests identify executed results and their limits; earlier failed attempts
remain preserved. The first fresh review returned FIX REQUIRED BEFORE ACCEPTANCE for a native
fixture wildcard IPv6 listener. That rejected review and native evidence remain
preserved. The bounded correction serves the same configured Nest application
through explicit ::1 and 127.0.0.1 sockets in each of two API PIDs. Actual bound
addresses and closure of both sockets are asserted. Q and the full 3-suite/22-body
INT selection were rerun successfully on fresh migrated R3 dependencies; all
production and UNIT/E2E/composition/DISC source is byte-identical to earlier gates.
The final bounded independent review accepted the correction and provenance.

Final TWO PIDs 58548/58550 used loopback ports 61118/61119 and 61177/61178,
shared PG60942/Redis60943/DB0 and identical security configuration. Alternating
requests consumed one 10-request budget; three 20-request barriers each admitted
10/rejected10 with Redis counter20/TTL65. Both children closed both sockets,
PG pools and Redis clients and exited naturally0. Final read-only audit confirms
69 recorded runner/child identities absent and all three exact R1/R2/R3 projects
removed with zero remaining containers/networks/volumes. No forceExit.

The full fresh report is
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/b3/B3_FINAL_INDEPENDENT_REVIEW.md`.
CORRECTED_CANDIDATE_PROVENANCE.json, FINAL_GATES_CORRECTED.json,
B3_SECURITY_EVIDENCE_CORRECTED.json, DIFF_HYGIENE_FINAL.json and
FINAL_PROCESS_TEARDOWN.json preserve source, command, outcome and teardown limits. Global D-24 and unchanged D1 OAuth session
500/D2 encrypted accessToken response exposure still prevent VERIFIED. C1 still
needs a true non-owner tenant fixture, bypass inventory and D-19 contract; D1 needs
bounded D-17/D-24 containment; D2 depends on D1 and separate secret/key decisions.
Do not start the next milestone automatically. Historical records below remain.

### P0-B2 local completion / independent acceptance (2026-10-06)

**P0-B2 DONE/BLOCKED — SAFE TO ACCEPT AS P0-B2 DONE/BLOCKED.** Fresh
independent security review accepted exact executable candidate
`bb24f5b271ee2dcf95770c133720e0cd6ebea6d4`, with no remaining B2 blocker.
The reviewer independently passed 85 focused/wiring test bodies, 11 synthetic-I/O
race checks, all-source types and source/artifact/scope/retention provenance.
Real PostgreSQL/Redis/HTTP/WS evidence was inspected author execution evidence,
not an independent rerun. The full report is
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/b2/B2_FINAL_INDEPENDENT_REVIEW.md`.
This closes the review prerequisite; D1/D2 and broader qualification still prevent
VERIFIED. Fresh
independent A3 review returned **SAFE — GLOBAL
BOOTSTRAP READY FOR B2** for exact `71a6565cb74a43e636b28cbafc88b2bb6207f50e`.
A3 bootstrap blocker is closed; its separate remote CI/product/lifecycle debt
and E1 DONE/BLOCKED status remain. Owner **D-25** is accepted: no deployed user
estate or legacy token/session compatibility; obsolete development credentials
must reauthenticate. [B2 Ready inventory and bounded design](plans/2026-10-05-b2-access-invalidation.md)
records actual token issuers/guards/all gateways, both session models, Redis
outcome collapse, exact pre-edit manifest and relevant callers. No B2 production
edit preceded this inventory. No B3/C1 work, push or deployment.

Current access and refresh JWTs now require explicit purpose, Auth UserSession
ID, password generation, JTI and issuance/expiry plus existing identity claims.
The registered bearer `jwt` strategy, board namespace/mounted message guard,
notification authentication/messages/private delivery and reconnect share the
existing TokenService current-state validator. The non-global AuthTokensModule
owns the existing token/lock providers once; no new authentication framework or
forwardRef cycle. Pending 2FA never creates final tokens/session/cookies before
verification. Login and refresh response/cookie contracts remain.

The security store reuses the existing Redis client, distinguishes genuine
absence from unavailable/corrupt state, requires successful writes and atomically
increments lock counters with TTL. General fail-soft caching remains unchanged.
Auth session ownership/expiry/deletion, current DB organization/password generation
and account lock gate admission. Exact SHA256 refresh hashes rotate through a
repository compare-and-set; detected reuse/concurrent loss revokes Auth sessions
and requires reauthentication. Both session models remain; optional enterprise
Session IDs are bound to the current authenticated owner, active/unlocked/unexpired
state. Logout succeeds only after access revocation and linked Auth row deletion;
password change uses an expected-generation compare-and-set and its existing
synchronous deletion policy. Existing-user writes update only their intended
columns, preventing stale snapshots from restoring old password state.
Stats expose real repository values or explicit unavailable, with failure tests.

| Local B2 gate | Actual result |
|---|---|
| Runtime / dependencies | Node 22.23.2 / npm 10.9.8; accepted E1 clean installed artifact reused, unchanged package/lock; no fresh install claimed |
| Failing-before / passing-after | Corrected baseline fixture on exact A3: 22 credential assertions fail, 0 setup errors; current shared-validator suite: 22/22 pass; earlier malformed test fixture preserved separately |
| Non-mutating lint / boundaries | 1200 TS files; 0 errors / same 5 inherited warnings; no suppression or new production any/forwardRef |
| Build / production types / all-source types | All exit 0 |
| UNIT | 130 suites / 855 passed bodies / 0 failed / 0 skipped; all 799 accepted A3 bodies retained, 56 added |
| DISC | 130 UNIT + unchanged 2 composition + 2 INT + 4 E2E; original tenant and all 3 original whole-app suites retained |
| INT | 2 suites / 13 passed / 0 setup errors; 4 real Redis absence/durable deny/ACL denial/disconnect/recovery/timeout/atomic-counter cases plus unchanged 9 tenant characterization bodies |
| E2E / SEC | 4 suites / 38 executed bodies / 0 setup errors; 36 passed / 2 failed. New B2 suite: 31/31 pass through actual global HTTP guards and production Redis Socket.IO adapter; original root: 2/2 pass |
| CONC | Real PostgreSQL competing refresh has at most one winner, detects reuse and invalidates sessions conservatively |

The first independent review of B2 `0e959a1b03ec230dcb17bbff8ccbc20a1f91783a`
independently reproduced a generation-upgrade race and present-Redis-JSON-null
admission, then hit a usage limit before its final verdict. That candidate is
superseded, with no acceptance claim. The bounded correction compares issuance
against the authenticated password generation/organization, retains the verified
pending-2FA generation through OTP/final issuance, and checks refresh generation
again before minting. Redis present JSON null is corrupt/unavailable rather than
absence. Two issuance races and present-null first fail on the old candidate
(39 bodies, 36 passed / 3 failed, no setup errors); corrected focused checks pass
43/43. All prior assertions remain; real Redis also tests the present-null state.

Fresh independent review of `c29dc2755680e71aca4ea7185d43056cbd9526d4`
returned **FIX REQUIRED**: logout's obsolete full-user refresh-hash clear could
restore password state, and concurrent password changes could reuse a generation.
A separate read-only follow-up demonstrated ordinary profile/avatar snapshot
writes could undo the new password compare-and-set too. Those reports remain
immutable. The bounded prerequisite additions (Ready addenda 3/4) cover only the
existing password repository/service and user-write paths; no schema or account
redesign. Logout removes the obsolete write. Password rotation atomically updates
only its hash/generation if the observed generation remains current; a stale
rotation returns 409/re-authentication, before claiming success. Profile, email
verification, activation, deletion and lifecycle scrub use existing partial-update
persistence, retaining their whitelists, return contracts, audit/events and cleanup.

Real whole-app PostgreSQL regressions reproduce both c29 races (37 executed,
33 passed / 4 failed including the two unchanged later-owner failures), then
reproduce the remaining profile race after the first two fixes (38 executed,
35 passed / 3 failed). Final 31/31 B2 bodies pass, including all three regressions
and issuance from the intervening authenticated principal after the winning
password change. Four added user-behavior characterizations pass before and after.
An initial wrong-instance repository spy did not reproduce logout; a prototype
spy observes all existing adapter instances. Repeated fixtures exhausted actual
rate limits; those attempts are preserved, and final runs use fresh isolated
fixtures without weakening limits or replacing guards. A sandboxed UNIT attempt
could not bind loopback; final UNIT reruns with authorized local sockets pass.

Final source-only snapshot `profile-correction-r17` reruns all local gates on a
fresh uniquely labeled migrated fixture. Earlier `correction-r11` restored runtime
verification after Docker had stopped.
The infrastructure failure attempt records 0 whole-app bodies honestly; no fake
pass or test skip. Old owned fixtures were removed before replacement. Only
those disposable fixtures are cleaned up; Docker remains available to the owner.

Whole-app failures remain **P0-D1** (`req.session.oauthState` assignment without
a session, expected OAuth redirect 302 versus actual 500) and **P0-D2** (encrypted
provider accessToken returned rather than redacted). Neither assertion was
weakened. ClickHouse is deliberately absent; existing startup logs and generic
cache `opossum_1.default is not a constructor` failures remain their runtime/cache
owners. B2's security provider bypasses that fail-soft path. The password-change
fixture supplies only an external HIBP HTTP response; real breach parsing, policy,
CSRF, Argon2 and DB/session invalidation execute. Earlier attempts unintentionally
used a public synthetic hash-prefix lookup after the inherited generic cache
failed; preserved logs are not relabeled as network-free evidence.

Exact command/exit/body/source provenance, pre-edit manifests and related caller
addenda (58 changed paths), failed attempts and independent reviews are under
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/b2/`.
Remote CI/branch protection and broader production/multi-instance qualification
are unexecuted. No VERIFIED or production-ready claim. MIG adds no schema or
policy; official E1 migration is fixture admission. Shared-instance/load/runtime
qualification stays with I/P9; storage/scanner behavior is unchanged.

All owned R11/R13/R14/R15/R16 fixture IDs/labels were checked before teardown;
their containers/volumes were removed and label absence confirmed. Docker remains
running for the owner. Final process audit checks 154 recorded groups: no owned
test/review group remains, no forceExit or process kill. One old numeric PID was
reused by the macOS Metal compiler after a recorded absence; both audit attempts
are preserved in FINAL_PROCESS_TEARDOWN.json and FINAL_PROCESS_TEARDOWN_R2.json.
The synthetic-HOME reviewer provenance initially missed the owner's Git ignore
file; corrected explicit Git excludes configuration passes, without reading or
changing the existing ignored local settings file. Failed attempts remain intact.

Next: separately authorized decision/Ready preparation; do not start B3 or C1.
B3's identity prerequisite is locally stable, but D-26 shared-state admission
failure policy is unresolved. D-24 deployment/remote-CI topology remains broader
qualification debt; the already approved synthetic loopback topology permits
bounded local preparation, without settling production enablement.
C1 still needs tenant/bypass inventory, non-owner fixtures and D-19 required audit
sink/privileged-operation acceptance; passing fail-open characterization is not
tenant certification.

### Adopted completion program — E1 integration / A3 bootstrap correction (2026-10-05)

**P0-E1 DONE/BLOCKED.** Final independent acceptance returned
**SAFE TO MERGE AS P0-E1 DONE/BLOCKED**, with no critical findings, for exact
`45475988877a63c2fca50ed81e62f329bfc8d7b7`. Local `main` fast-forwarded from
`530938f76076afeace790334817943d5da342a68` to that exact candidate, with clean
working tree and identical reviewed tree. E1 implementation/history is unchanged;
no push or deployment. Remote CI and later-owner product defects remain blockers.

**P0-A3 bounded bootstrap correction DONE/BLOCKED — fresh independent review
pending.** Branch `codex/a3-storage-bootstrap` starts at accepted E1. The
[bounded design](plans/2026-10-05-a3-storage-bootstrap.md) records all three
eager S3 paths, the frozen manifest and evidence-driven prerequisite additions.
Attachments now register only their selected storage adapter; default local
mode remains, unsupported selections reject explicitly. Report streaming and
emailed links retain S3 and their signed-link TTL, through an injected memoized
factory that constructs S3 only when a report needs it. S3 validation and provider
implementations are unchanged. No dummy AWS values, storage/security provider
overrides, new global module or service locator.

Actual startup exposed the harness's missing synthetic OAuth `ENCRYPTION_KEY`
and cold-start hook timeout. The disposable fixture supplies that key, and the
existing E2E config has a bounded 30-second timeout; no assertions or discovery
were removed. An external resource trace found six existing audit-worker flush
intervals after three apps closed, with no TCP sockets. A module-destroy hook
clears each worker's own timer; audit buffering/delivery policy is unchanged.

| Local correction gate | Actual result |
|---|---|
| Runtime / dependencies | Node 22.23.2 / npm 10.9.8; reused accepted E1 clean installed artifact, unchanged lock SHA-256 `1034dd42e9a0adff9dff6a82f6add6fbf6efc62f1e29ab5904752cb40c9eab14`; no new installation claimed |
| Selection before / after | old source: 4 passed / 4 failed; corrected selection/report factory: 10 passed; timer lifecycle first fails on old worker, passes after cleanup |
| Non-mutating lint / boundaries | exit 0; 1190 TS files; 0 errors / same 5 inherited warnings |
| Build / production and all-source types | each exit 0 |
| Complete UNIT | exit 0; 125 suites / 799 passed; all accepted 788 case identities retained, 11 additions; no skipped/todo/setup failures |
| DISC | 125 UNIT + 2 composition + 1 INT + same 3 whole-App E2E owners; no required path excluded |
| Schema / dependencies | official E1 migration CLI exit 0; owned tmpfs loopback PG 17.11 / pgvector 0.8.7 and Redis 7.4; no synchronize, ad hoc schema or shared database |
| Tenant INT | exit 0; 1 suite / 9 executed, passing bodies |
| Whole-App E2E | exit 1; same 3 suites / 0 setup failures / all 7 actual bodies execute, 7 fail with `Unknown authentication strategy "jwt-cookie"`; B2-owned registered-path failures, unchanged assertions |
| Teardown | final E2E exits naturally; apps/DB/Redis/queues close, worker intervals cleared; no forceExit. Existing bounded cache ping timers can produce Jest's one-second warning before natural exit |

Append-only evidence:
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/`.
Command ledger, frozen manifests, source hashes, before/after JSON, actual body
counters, resource allocation stacks, failed attempts and owned cleanup remain.
Exact commit candidate and fixture absence will be pinned externally after
delivery. No failed attempt is overwritten or relabeled green.

Residual owners: **B2** registered `jwt-cookie` strategy/admission/invalidation;
**A3/I3** retain unexecuted remote CI and broader lifecycle certification;
**Projects/P2.1** hard-remove versus soft-delete; **Search/P3.1** rank pagination
alias; **C1/C2** tenant/fail-open/RLS; **P5-03** document-vector alignment;
**release integrity** uploader NOT NULL versus SET NULL FK inconsistency.
Audit duplicate registration/buffering/delivery and existing cache/circuit
failure behavior remain their owning milestones. B2, D-25 and later work have
not started. Only a fresh **SAFE — GLOBAL BOOTSTRAP READY FOR B2** independent
verdict permits the next phase.

### Adopted completion program — P0-E1.2/E1.3 local completion record (2026-10-04)

**P0-E1 DONE/BLOCKED — independent final review pending.** E1.1 corrective
independent review returned **SAFE TO CONTINUE TO E1.2** before any implementation
or evidence update. E1.2 and E1.3 implementation and local E1 gates are complete;
this is not VERIFIED, remote CI certification, full AppModule certification or
the separate final independent review.

Branch `p0-e1-schema-lifecycle`, clean accepted E1.1 base
`115e38aeb43078434bad4581d35b4ada675c1c4f`. Phase A reviewed only
`f44b44d19bd077f2a805a4c68c1ab65a7b623f89..115e38aeb43078434bad4581d35b4ada675c1c4f`.
It independently confirmed removal of replication before driver construction,
actual installed TypeORM/pg single-target resolution without a socket, all
run/show/revert/generate entry points, preserved non-replication options and prior
tests. Corrected tests: 40/40; copied onto old source: 31/40 passed, 9 failed.
All 14 historical migrations, packages/lock and Invite correction were unchanged
during Phase A. Six metadata paths had exact 83-class / 84-entry / 83-table parity
and 14 migration identities. Phase-A Q and UNIT passed (123 suites / 788 tests).
Its initial stale-dependency/sandbox failures and all subsequent outputs remain.

After that verdict, an owned Docker PostgreSQL **17.11**, pgvector **0.8.7** fixture
was established before schema editing: tmpfs, loopback dynamic port 53595,
synthetic role `zenith_e1_fixture`, only `zenith_test_e1*` disposable databases.
Redis 7.4 was added at loopback port 53746 solely for A3 E2E. No unknown/shared
database, owner credential, deployed estate or provider account was accessed.
D-18 remains development-only/no past or current users.

E1.2 code commit: **`4da4e9fc08b75c0003fca7f555411e184cabbe0f`**. The bounded
certification/runbook/roadmap delivery commit follows; its exact candidate HEAD
and source/evidence hashes are recorded in external `FINAL_STATE.json`.
No accepted history was rewritten; no merge, push or deployment was performed.

The [14-row disposition/design record](plans/2026-10-04-e1-schema-lifecycle.md)
was written before migration editing. All 14 unapplied development files are
replaced by one frozen `PreDeploymentBaseline1791072000000`, with no meaningful
data-transforming forward migration. It creates the full entity union and
justified DB-only objects. Compatible `user_security_settings` projections share
one physical table; duplicated identical unique keys are folded once. Search SQL
uses the canonical `"searchVector"` maintained by an insert/update FTS trigger.
Current executable issue vector/HNSW objects remain; document segments stay
`double precision[]`. Exactly 14 characterized project FKs use RESTRICT, others
retain entity semantics; the membership role FK uses SET NULL. No invalid RLS
policy or fabricated tenant field is installed. C2/P5-03 remain separate owners.
Shared config explicitly sets `migrationsTransactionMode:'all'` and
`installExtensions:false`, alongside all three false mutation flags. CLI owns
extensions/migrations; runtime replication, TLS, timeout and discovery contracts
remain intact. Baseline down refuses destructive reversal.

| Final local check | Actual evidence/result |
|---|---|
| Node / npm / clean INSTALL | 22.23.2 / 10.9.8; clean disposable cached-offline npm ci exit 0, 1569 packages; unchanged lock SHA-256 `1034dd42e9a0adff9dff6a82f6add6fbf6efc62f1e29ab5904752cb40c9eab14` |
| Non-mutating lint, including configured import boundaries | exit 0; 1187 TS files, 0 errors / 5 inherited warnings (14 removed migrations, one added) |
| Build / production tsc / full-source tsc | each exit 0 on committed E1.2 source |
| UNIT | exit 0; 123 suites / 788 passed; 0 failed, skipped, todo or setup errors |
| Offline target / runtime metadata | exit 0; installed-driver explicit target; six exact 83-class / 84-entry / 83-table paths, one exact migration; synchronize/migrationsRun/dropSchema/installExtensions false, transaction all |
| Fresh MIG / show | official CLI exit 0; one pending then one applied baseline; exact ledger timestamp 1791072000000/name; no manual schema/sync/fake ledger |
| E1 real-PG certification | 2/2 tests PASS; 83 application tables + ledger, 939 columns, 84 PKs, 114 FKs, 22 unique constraints, 6 checks, 297 indexes, 43 enums; exact identity/type/default/key checks, explicit DB-only differences |
| Project protection / shared projections | All 14 isolated deletes reject 23503 with their own constraint, parent/child preserved; both shared repositories preserve each other's fields; role delete SET NULL preserves membership |
| Populated no-op | official CLI exit 0, zero pending; exact ledger/catalog/all rows unchanged |
| Failure / corrected rerun | controlled missing-function error 42883, exit 1; rollback leaves only empty CLI ledger, no app objects/extensions or failure marker; corrected official rerun exit 0, schema equals clean |
| Revert / restore | official revert exit 1 before DDL, all rows/schema/ledger preserved; pg_dump/pg_restore exits 0, 48 linked synthetic app rows across 16 tables, IDs/relationships/ledger/sequence state preserved |
| Canonical schema fingerprint | clean/no-op/recovered/restored all `e28e86721da9efc203128d5ced4fcd54b945eb0ae521455f41bde5ff4f23decb` |
| A3 tenant INT | exit 0; 1 suite / 9 passed / 9 executed bodies; no skipped/todo; includes existing fail-open characterization, not C1/C2 certification |
| A3 whole-App E2E | exit 1; schema admission and owned PG/Redis checks passed; 3 suites / 7 bootstrap failures / 0 bodies; eager S3StorageProvider requires AWS_S3_BUCKET even with local storage; open-handle descendants stopped, failure outputs preserved |

The reusable `backend/test/harness/schema-lifecycle.cjs` and
[lifecycle runbook](DATABASE_LIFECYCLE.md) document safe fresh installation,
snapshots, explicit transaction mode, refused down and tested new-database restore.
Fingerprint normalization uses PostgreSQL itself to reparse CHECK definitions in
session-local temporary tables; dump/restore distributes casts in two checks.
Raw definitions, initial unequal inventories and corrected equal inventories are
retained. No structural drift is discarded by regex. SQL review enumerates all
74 CASCADE actions in 72 FKs as exact entity/junction semantics, certified by
real catalog parity. Baseline has no TRUNCATE, DROP TABLE/COLUMN, permissive
existence checks, broad catches, ignored extension failures or ledger manipulation.

Evidence root:
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a107a9-48cf-7db1-93e8-1d95f876efff/zenith-p0-e1/`.
`COMMANDS.jsonl`, phase-a artifacts, final Q/UNIT logs, SQL_REVIEW.json, complete
catalog/data snapshots, LIFECYCLE_ASSERTIONS.json, INSTALL_FINAL.json, dump/restore,
fixture details, runner, source hashes and final candidate report retain successes
and failures. No earlier failed artifact is overwritten. Both label/ID-verified
tmpfs containers were removed, and absence is confirmed in TEARDOWN.json. That
record also corrects a case-sensitive post-removal assertion and its mistaken
intermediate explanation; the failed artifacts remain.

Residual blockers: **independent final reviewer** owns candidate acceptance;
**A3/D3/I3** own storage provider/bootstrap fixture composition and resulting
open handles; **Projects/P2.1** own command hard removal versus soft-delete contract;
**Search/P3.1** owns rank-pagination alias failure characterized by real repositories
(schema FTS insert/update SQL passes); **C1/C2** retain tenant/fail-open/RLS work;
**P5-03** retains vector/retrieval/publication alignment. Remote CI remains unexecuted.
None was implemented in E1. Next step is the separate independent final review
of the exact recorded candidate. B2/C1 or any other milestone was not started.

### Historical P0-E1 preparation and correction record (superseded above, 2026-10-04)

**P0-E1: BLOCKED. E1.1: DONE/BLOCKED — implementation complete; independent
corrective review pending. E1.2: NOT STARTED / BLOCKED pending acceptance of
corrected E1.1 and a disposable PostgreSQL fixture. E1.3: NOT STARTED / depends
on E1.2.** The fresh-baseline defect remains unrepaired. No current migration,
DB-backed INT/E2E, preservation/recovery or remote CI certification is claimed.

Branch: `p0-e1-schema-lifecycle`. Base: reviewed A3
`d883faa8b18b787ebb18830c59d43285fb49761b`. Original E1.1 implementation:
`4665a392c93d3a24a00669849bdbe168a89d6e07`; reviewed delivery:
`f44b44d19bd077f2a805a4c68c1ab65a7b623f89`. The correction started at that exact
HEAD with a clean tree and the configured human Git identity. Its exact delivery
HEAD is pinned in external `zenith-p0-e1/correction-20261004/FINAL_STATE.json`.
No prior commit was rewritten, and no merge or push was performed.

**D-18 disposition:** owner confirms development only/no past or current users.
Repository migration history, tracked dump/ledger paths, tags, deployment
examples, Compose persistent-volume conventions, audit and A3 evidence identify
no authoritative applied schema or supported deployed estate. Unknown/shared
databases and owner credentials were not accessed. The unapplied development
chain may be corrected before deployment; reopen D-18 if contradictory
authoritative applied-history evidence is supplied. No fictional legacy upgrade
matrix was created. All 14 migrations remain unchanged by this correction.

Original E1.1 makes the database factory pure, corrects application-wide
source/dist discovery, parses booleans/integers explicitly, and disables
synchronization/automatic migration/schema dropping in every runtime mode. True
schema-mutation flags are rejected. Invite's existing nullable email has explicit
varchar metadata. Those accepted changes remain unchanged.

**Independent review blocker and correction:** the original CLI checked five
base `DATABASE_*` fields, then reused production replication. Blank master
host/database overrides resolved through installed pg to ambient `PGHOST` /
`PGDATABASE`, superseding the validated target. The offline before probe exits
1 with `ambient-host.invalid / ambient_database`; no network connection occurs.
The correction constructs one explicit migration DataSource using the shared
factory's metadata/options with replication removed **before driver
construction**. Runtime production replication is unchanged. The CLI rejects
missing/whitespace-only required fields without echoing their contents. Existing
backend `.env` loading and process-environment precedence are unchanged; ambient
`PG*` variables are preserved but cannot redirect a complete explicit target.
All four DataSource-using migration scripts retain the shared corrected entry.

| Corrected E1.1 check | Actual result |
|---|---|
| Supported runtime | Node 22.23.2 / npm 10.9.8; each exit 0 |
| Dependency provenance | Reused original E1 clean installed artifact with unchanged lock; no new install claimed |
| Read-only lint | exit 0; 1200 checked files; 0 errors / same 5 inherited warnings |
| Build / production typecheck / full-source typecheck | each exit 0 |
| UNIT | exit 0; 123 suites / 788 passed / 0 failed, skipped, todo or setup errors; all previous 772 identities retained |
| Config suite before / after | 40 tests: before exit 1, 31 passed / 9 failed; after exit 0, 40 passed; 16 new target cases, zero skipped/todo/setup errors |
| Effective driver target | Actual TypeORM pool options + installed pg resolution: one explicit pool, no replication/default/ambient redirect; original reproduction now exit 0 |
| Offline metadata parity | All source/CLI/production/A3-fixture/compiled paths: 83 classes, 84 metadata entries including 1 junction, 83 physical tables; exact identity/metadata parity and 14 migrations |
| Migration-script missing-target negatives | run/show/revert/generate each exit 1 naming DATABASE_NAME before connection; snapshot ts-node project explicitly selected because dependencies are symlinked |
| A3 discovery | exit 0; 123 UNIT + 2 composition + 1 INT + 3 E2E owners; no required path removed |
| Migration file integrity | All 14 files byte-identical to f44b44d; runtime factory, Invite, package/lock, CI and harness unchanged |
| MIG, no-op, preservation, recovery, DB-backed INT/E2E and remote CI | BLOCKED; execution SKIPPED, never PASS |

Failed-before probes/tests, intermediate formatting failure (6 errors / 5
inherited warnings), and snapshot CLI project-resolution failures are retained.
The latter used ts-node's install-artifact defaults; selecting the unchanged
snapshot tsconfig reaches the required-target guard. No package/configuration
fix or network call was needed. Prior E1 failed evidence and original 24-test /
772-unit results remain historical artifacts, preserved separately from current
correction checks.

Historical A3 evidence establishes 14 migrations / zero applied, first
`ALTER TABLE issues` failing with 42P01 and rollback. That is artifact evidence,
not a fresh E1 reproduction. Current offline source confirms no core-schema
baseline. [Database lifecycle contract](DATABASE_LIFECYCLE.md) and external
`zenith-p0-e1/` evidence retain D-18, migration/entity inventories, commands,
failed/passing runs, metadata and artifact hashes.

**No additional RAG owner decision blocks E1.2.** The accepted review permits a
later baseline of the current authoritative segment `double precision[]`
representation. Final vector type/dimensions/indexes/retrieval and ingestion /
publication alignment remain P5-03; no RAG completion is claimed.

Next prerequisite is the **narrow corrective E1.1 independent review**. Only
following acceptance may separately authorized E1.2 establish its fresh baseline
using disposable PostgreSQL 17 with required pgvector capability; E1.3 follows.
Redis is an A3/E2E dependency, not this correction's prerequisite. B2/C1 and A3
migrated certification remain gated on E1. No baseline, migration/extension,
preservation/recovery, deployment or other milestone work was performed.

### Adopted completion program — P0-A3 honest harness record (2026-10-02)

**P0-A3: DONE/BLOCKED. A3.1: DONE/BLOCKED. A3.2: DONE/BLOCKED.** Bounded implementation is complete; migrated INT/E2E and full application lifecycle certification remain blocked on **P0-E1**. Remote CI and independent read-only review are unexecuted. No VERIFIED or production-readiness claim.

The owner authorized P0-A3 only. Branch: `astra/p0-a3-honest-e2e-harness`. Clean starting base: reviewed A2 `aac40e4fbd086f6df20b206999036fae6fcebc7d`, already containing A1/B1; no merge was performed. Local `main` remains at A1. No unrelated drift or overlapping active implementation owner was found. D-24 remains unresolved; only disposable local fixtures and synthetic secrets were used.

Executable candidate: **`55da6ade312c9e811d3e50cff57234062e039db4`**. The documentation-only delivery commit follows; its exact review HEAD is pinned in the external A3 evidence record. Review all four implementation commits, separately bounded:

- `cab1ee6` — A3.1 registered application provider ownership/visibility repairs.
- `14c53ca` — A3.1 named discovery, body/assertion counting and missing-dependency failure.
- `3e7b796` — A3.2 unchanged HTTP-stack extraction and actual credential/global-admission E2E construction.
- `55da6ad` — A3.2 isolated dependency fixture, teardown and required CI job.

A3.1 preserves actual guards/policy. Auth re-exports its imported capability-owner modules, removing the reproduced invalid `ACCOUNT_LOCKOUT_POLICY_TOKEN` export. Additional registered graph failures required existing Cache/JWT/AI/access-control/CSRF capability visibility. CookieService and invite-query registrations were moved once into two non-global leaf owner modules to avoid reciprocal imports. The project-generation queue constant moved unchanged out of its importing module to remove circular initialization. No new forwardRef, global module, fake security provider or duplicate policy binding. Both invite/project controllers remain identical to the reviewed base; their existing duplicate-route authorization ambiguity is C1/B2 debt.

Discovery explicitly partitions source UNIT, synthetic service composition, real tenant-repository INT and whole-app E2E. Both E2E suffixes and `test/integrations` retain named owners. Required-job wrappers reject missing/extra/unowned/duplicate discovery, zero/assertionless/skipped/partial runs and configuration/exit bypass flags. A Circus counter records runnable bodies separately from registered setup failures. Tests preserve tenant assertions and integration redaction assertions. Real login replaces placeholder JWT; the empty OAuth skeleton becomes an incomplete-callback denial without provider exchange.

HTTP middleware/pipes/filters/interceptors were extracted unchanged to `configureApplication`; a TypeScript token comparison confirms all **622 executable tokens** of the original HTTP-control block are preserved. Six bounded HTTP tests exercise validation, serialization, error shape, headers/CORS, cookies and raw webhook bytes. Whole-app E2E keeps actual AppModule/global guards, repositories and interceptors; its real PostgreSQL DataSource explicitly forbids synchronization, automatic migration and schema dropping. Process TLS/listening, Swagger/Pino and WS Redis remain in main and are not certified here.

Current local evidence (Node **22.23.2**, npm **10.9.8**; source-only snapshots use the unchanged-lock A2 clean dependency artifact, not an A3 clean-install claim):

| Gate | Actual result |
|---|---|
| Q: read-only full ESLint | exit 0; **0 errors / 5 inherited warnings**, no new findings |
| Q: build / production types / all-source types | all exit 0 |
| UNIT | exit 0; **122 suites / 748 passed / 0 failed, skipped or todo** |
| A2 throttler/storage regressions | exit 0; **2 suites / 33 passed** |
| DISC | **122 source + 2 composition + 1 INT + 3 E2E**, no duplicate ownership or required exclusion |
| Registered DI + real cookie-owner checks | **2 suites / 2 passed**; whole-App preview checks graph only, not resource boot |
| Bounded HTTP controls | **1 suite / 6 passed** |
| Synthetic integration-service composition | exit 0; **2 suites / 7 passed / 7 bodies**, no DB/provider certification |
| Required INT with failed official schema | exit 1; **1 started suite / 9 setup failures / 0 bodies**, BLOCKED on E1 |
| Required E2E with failed official schema | exit 1; **3 started suites / 7 setup failures / 0 bodies**, BLOCKED on E1 |
| Dependency/discovery negatives | PG/Redis missing/unreachable, zero/excluded/missing discovery, empty body, partial selection and assertion-override all exit 1 as intended |
| Fixture lifecycle | successful availability and failing migration runs terminate; handled SIGTERM exits 1 and removes owned containers/network/workspace/test scratch |
| CI | YAML and unchanged-existing-job comparison pass; exact new shell command locally exits 1 at E1, including pipefail through tee; **remote run unavailable/unexecuted** |
| Diff hygiene | `git diff --check` exit 0; complete implementation diff reviewed |

Actual dependency availability: **PostgreSQL 17.11**, **pgvector 0.8.7 available, not installed**, **Redis 7.4.11**. Dynamic loopback ports, unique compose project, database `zenith_test_a3`, role `zenith_fixture` (same disposable role for CLI/app, not non-owner/RLS certification), Redis DB 0, tmpfs-only data. No shared development service, backend/worker container or live provider was used.

**E1 blocker reproduced:** unchanged `npm run migration:run` finds 14 migrations / 0 previously applied and fails in `AddSearchVector1735235000000`: `relation "issues" does not exist` (`42P01`), then rolls back. Post-failure reads confirm `issues` and `projects` absent and 0 executed migrations. The official CLI creates its normal migration ledger only; A3 did not modify migration/config/history, fabricate schema, synchronize, mark migrations or repair E1. The fixture launcher stops dependent execution on this failure. Separate required-job schema negatives prove nonzero refusal before application boot/writes. All owned fixture resources were removed.

The initial Redis-unavailable probe emitted a 2-second disconnect timeout warning. This A3-owned probe cleanup was corrected by not disconnecting an already closed ioredis client; normal and detectOpenHandles reruns exit 1 without that warning or forced exit. Earlier failed implementation runs remain preserved and are explicitly classified as corrected editing errors, not inherited blockers.

Residual debt: **E1** schema lifecycle blocks real tenant bodies, actual whole-App resource boot/admission and queue/app teardown proof. **B2/C1**, **D1** OAuth state/session, **D2** integration credential redaction remain source-level concerns; no new executed product assertion failure was reproduced past the schema boundary. Full CLI root is outside the selected application bootstrap and remains unverified. D-24 constrains evidence to local synthetic topology; remote CI/branch-protection and independent review remain unavailable. The five inherited warnings stay with their A2-recorded owners.

Evidence: `/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a3/` contains `EVIDENCE.md`, append-only `COMMANDS.md`, frozen/final inventories, source/artifact hashes, DI/discovery/body counts, unit/INT/E2E JSON, dependency losses, fixture topology and teardown, failed runs and CI local evidence.

Next dependency: **P0-E1 preparation/implementation, only after separate owner authorization**. B2 still requires A1/A3/E1/B1; C1 still requires A1/A3/E1. No next milestone, merge, push, deployment, provider call or production-data operation was started.

---

### Adopted completion program — P0-A2 quality-gate record (2026-09-30; corrected 2026-10-01)

The owner authorized **P0-A2 only**. Implementation uses `astra/p0-a2-quality-gates`, starting from the supplied P0-B1 candidate `7b88cad02d52caf1de28e13b11389cbdc42990d8`, which incorporates reviewed P0-A1 `530938f`. Local `main` remains at P0-A1; it was not used as an assumed green/current implementation base. Startup tree was clean, with no unrelated drift or concurrent A2 owner.

**P0-A2: DONE/BLOCKED.** Current corrective executable candidate: `a09350e33dea87a400bd9bd10be2ca85cb9cc65f`. Independent review of delivery `aebeed9d8218cd95f18121c52ca85da23f3ca702` returned **FIX REQUIRED BEFORE MERGE**: artificial awaits changed Promise/effect ordering in seven synchronous implementations. Status temporarily returned to **IN PROGRESS — bounded Promise-ordering correction required**. The correction and local checks below are complete; fresh independent read-only review remains pending before merge. The adopted A2 card requires build/types/unit green **locally and in CI**; remote CI and applicable real STORE certification remain unavailable. This is not VERIFIED or production readiness.

The corrective commit changes only `UserThrottlerGuard.getTracker/getLimit/getTtl`, `LocalDiskProvider.upload/getDownloadUrl/exists`, `CloudinaryStorageProvider.getDownloadUrl` and their two existing test files. Non-async methods use synchronous native Promise executors, which settle scalar success immediately and preserve synchronous failures as rejections with the original reason. This avoids the extra await without new casts, suppressions or weakening the existing `prefer-promise-reject-errors`/`require-await` rules. Limits, TTL conversion, storage policy, scanner behavior and module wiring are unchanged.

Ordering evidence uses the installed `ThrottlerGuard.handleRequest`, initialized through its real lifecycle. Pre-A2 methods: **counter increment → queued checkpoint**; reviewed artificial-await methods: **queued checkpoint → counter increment**; corrected methods: **counter increment → queued checkpoint**. All seven direct settlement checks likewise restore **fulfilled → checkpoint**. The new tests first fail on the reviewed production source: **2 suites / 25 passed / 8 failed / 0 skipped**, exit 1. An isolated fixture with the three production files from pre-A2 `7b88cad` passes all eight selected ordering tests (25 deliberately unselected cases); this is method-level baseline evidence, not whole-base certification.

Fresh correction checks use Node **22.23.2**, npm **10.9.8**, unchanged-lock dependencies from the prior isolated clean install, disposable source snapshots excluding `.env*`, and synthetic configuration. No dependency installation or external certification is newly claimed.

| Correction gate | Result |
|---|---|
| Targeted throttler | PASS, exit 0: 1 suite / 12 passed / 0 failed/skipped/todo. |
| Targeted storage | PASS, exit 0: 1 suite / 21 passed (10 LocalDisk, 11 Cloudinary) / 0 failed/skipped/todo; synthetic I/O only. |
| Full read-only ESLint and `npm run lint` | PASS, both exit 0: 1187 checked files / 0 errors / the same 5 inherited warnings; no new warning identity or lost checked path. |
| Build; production/full-source typechecks | PASS, each exit 0; `--noEmit --incremental false` for both TypeScript checks. |
| Complete serial unit suite | PASS, exit 0: 118 suites / 735 passed / 0 failed/skipped/todo/setup errors. All 725 previous case identities retained; 10 new regressions. |
| Diff/scope | PASS: complete correction diff reviewed; `git diff --check` exits 0; verified snapshot matches checkout source; only seven authorized production methods changed; no new production `any`, cast, suppression, checked-path exclusion or quality-rule weakening. |
| Remote CI / real STORE | BLOCKED; execution SKIPPED. Existing owning prerequisites and debt below remain unchanged. |

The first correction lint run found two test callback inference errors (2 errors / 5 warnings); explicit union parameter types fixed them. Failed intermediate runs are retained. [Current correction evidence and exact commands](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a2/CORRECTION.md) record reviewed/corrective/delivery SHAs, source hashes, counts and clean-tree evidence. No merge, push, deployment or next milestone was started.

The original frozen executable candidate was `ee7a8639a2021d0008b2d20f49e958aca8873b76`; its historical implementation/verification record follows. Those results do not replace the fresh correction checks above.

| Unit | Implementation / evidence |
|---|---|
| A2.1 | `10acf76`: lint checks without fixing; separate `lint:fix`; explicit production/full-source typecheck scripts; backend CI reads Node 22 `.nvmrc`, uses engine-strict install, and runs ordinary build, both typechecks, lint and serial unit tests. Frontend/image topology unchanged. |
| A2.2a–v | Twenty-two sequential finite diagnostic batches, each with a manifest, targeted checks, global lint trend and separate reviewable commits. Closed counts decrease **363/29 → 0/5 errors/warnings**. Complete commit/file/command ledger is external; failed intermediate runs and early subcommit sequencing deviations are retained for review. |
| A2.3 | Clean frozen candidate, fresh isolated install, direct and project-script quality runs, executable negative/public-import fixtures, retained test/coverage identities and complete diff review. This roadmap update changes no executable source. |

Fresh baseline on Node **22.23.2**, npm **10.9.8**: read-only lint exits 1 with **363 errors / 29 warnings / 52 affected / 1176 checked files**; build and both direct typechecks pass; **109 suites / 626 executed tests**, zero failed/skipped/todo. Baseline checks did not mutate source; the old configured lint script contained `--fix` and was not used as baseline verification.

- **PASS:** final clean `npm ci --engine-strict --offline` with lifecycle scripts, **1569 packages**, unchanged lock hash; build; direct production and full-source typechecks; both project typecheck scripts; direct lint and `npm run lint`, **0 errors / 5 inherited warnings / 3 affected / 1187 checked files**. No baseline lint file lost; eleven new test/declaration files checked.
- **PASS:** complete source units, **118 discovered/executed suites / 725 passed test bodies**, zero failed/skipped/todo/setup errors; exact CI unit command agrees. All 626 baseline case names retained and pass; 99 new cases. Source hashes and clean Git status unchanged across checks.
- **PASS:** disposable forbidden Boards import/type violation fails lint/types/build (exits **1/2/2/1**); public Boards token import passes lint/types. Fixture removed without touching tracked source. Parsed CI proof confirms blocking backend jobs and check-only commands; this is configuration proof, not remote execution.
- **BLOCKED / execution SKIPPED:** actual remote CI at candidate; real scanner/storage STORE integration added because SDK error/cleanup contracts were touched. Synthetic SDK/filesystem cases are bounded unit evidence and cannot certify private objects, real scanning or multi-store failure recovery. Owners **P0-D3/P0-I3**, with isolated fixture prerequisites **P0-A3.2/P0-E1**.
- **SKIPPED / pending:** independent review before merge. Whole-App and migrated DB journeys were not rerun or relabeled green: A1/B1 artifacts retain the pre-existing **P0-A3.1** `ACCOUNT_LOCKOUT_POLICY_TOKEN` failure and **P0-A3.2/P0-E1** fixture blockers.

Local semantic corrections are explicit: restore the existing CJS sanitizer's callable import (original snapshot reproduces three failures); replace broken CLI private repository access with the existing public repository token, retaining hashing/admin flags; preserve DTO trim/required-field and UTF-16 filtering semantics; preserve async rejection contracts; normalize plain Cloudinary errors without dropping metadata; narrow scanner/filesystem failures. Targeted tests protect these changes. No JWT/session/SAML/tenant policy, migration, dependency-graph, worker topology or workflow policy redesign occurred. ESLint/TypeScript configs, `.nvmrc` and lockfile are unchanged; no new production `any`, suppression or excluded source path.

Residual debt: four inherited unsafe-argument warnings (CSRF invalid test input: **P7-02**, behavior **P0-B3**; outbound webhook payloads: **P0-G5/P7-02**); one inherited floating `worker.terminate()` timeout Promise (**P1-04/P7-02**). Existing scanner nullable verdict is treated as falsy clean (**P0-D3.2/D-15**); existing disabled-scanner policy and Cloudinary stream-error/potential pending-upload and best-effort cleanup behavior remain **P0-D3/P3-06**. CLI root global/provider composition is still **P0-A3.1** debt; its registered command fixture does not certify the full CLI root. Broader identity/session/tenant guarantees remain **P0-B2/C1**.

[Evidence](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a2/EVIDENCE.md), [exact commands](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a2/COMMANDS.md), [batch ledger](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a2/batch-ledger.json) and final delivery provenance retain exact hashes, manifests, counts, environment and limitations. The master execution graph and other milestone statuses are unchanged.

Next milestone: **P0-A3 — Establish an honest integration and E2E harness**. Not started. No merge, push, deployment, live provider call or production-data operation was performed.

---

### Adopted completion program — P0-B1 containment record (2026-09-30)

The owner authorized **P0-B1 only** after the independent P0-A1 verdict **SAFE TO MERGE AS P0-A1 DONE/BLOCKED** and its local merge. At startup, local `main` was clean at `530938f76076afeace790334817943d5da342a68`; that reviewed revision was incorporated with no drift. B1 implementation uses `astra/p0-b1-saml-containment`.

**P0-B1: DONE/BLOCKED.** Code candidate: `8958f451b38fdc1ac77e1cfc9d9e03f4fd46cb9e`. This is security containment, not working federation or production readiness. Independent Astra Max security review remains pending before merge.

| Unit | Commit | Behavior / bounded evidence |
|---|---|---|
| B1.1 | `b439794` | Public login/callback return explicit 503; authenticators, provisioning and strategy construction also reject. Removed JSON identity defaults, user/admin/tenant writes and credential issuance from SAML. Twelve negative/composition cases pass at this commit. |
| B1.2 | `8958f45` | Deny all configuration capabilities, including metadata, diagnostics, activation and exported service calls. Existing contracts have no actor/tenant scope; no privilege or linking policy invented. Anonymous configuration calls retain JWT rejection; authenticated callers, including own-org administrators, receive 503 with no configuration data. Remove SAML persistence/core/audit imports and repository registration; retain unavailable public tokens. Final suite: 29 passing cases, including standalone real-module boot and real JWT guard/strategy HTTP cases. |

The intentional compatibility correction disables all SAML login/provisioning/configuration management, even administrative reads, while trust and scoped configuration policy remain unsettled. Existing entities/storage remain unchanged. Re-enablement needs D-02 / P6-13 trusted federation and protected tenant/admin configuration access; private-material storage protection remains P0-D2 after P0-E1. Never restore the unsafe JSON path as rollback.

Fresh verification used Node **22.23.2**, npm **10.9.8**, disposable source copies excluding `.env*`, a cleared synthetic environment and loopback HTTP fixtures. Repository dependencies were preserved. [Evidence](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-b1/EVIDENCE.md) and [exact command ledger](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-b1/COMMANDS.md) retain red, failed intermediate and final runs.

- **PASS:** unchanged-lock isolated `npm ci`; build; both `tsc --noEmit --incremental false` checks; **109 unit suites / 626 executed tests**, zero failed/skipped/todo; targeted security **1 suite / 29 tests**, zero failed/skipped/todo; complete diff hygiene. Configured import-boundary checks have zero violations. All eight changed backend files have zero lint findings.
- **PASS, bounded:** forged JSON/assertion input, cross-org existing email, wrong/missing config, privileged groups, direct service bypass attempts, ten config route variants across anonymous/non-member/member/own-org-admin/wrong-org-admin identities, and synthetic private-material absence in tested response/error bodies and captured path logs. No SAML guard/service is mocked. Users/blacklist I/O is synthetic. These are denial and no-write checks, not migrated DB isolation or whole-app certification.
- **FAIL:** read-only lint exits 1, **363 errors / 29 warnings**, unchanged from this branch's fresh baseline; zero new findings. Owner **P0-A2**.
- **FAIL / gate BLOCKED:** full E2E exits 1 with **2 suites / 10 setup failures / zero test bodies**. Nine require the missing isolated `TEST_DATABASE_URL` (**P0-A3.2/P0-E1**); one is the unchanged `AuthModule` export of `ACCOUNT_LOCKOUT_POLICY_TOKEN` (**P0-A3.1**). No repair absorbed into B1.
- **SKIPPED/pending:** independent Astra Max security review before merge; migrated dependency-backed SAML/tenant certification is BLOCKED, not waived. Deployed-control evidence is unavailable; no deployment performed.

Password, 2FA, ordinary JWT/refresh, API keys, sessions and OAuth production files are unchanged. Their full application journeys remain uncertified under the inherited A3.1 harness and P0-B2/C1 trust/tenant debt. No broader milestone is claimed fixed.

Next in the adopted default dependency order: **P0-A2**, only after separate owner authorization; A3.1 and A3.2/E1 remain the prerequisites for whole-app/migrated verification. No next milestone, merge, push, deployment, provider call or production-data operation is authorized by this record.

---

### Adopted completion program — P0-A1 execution record (2026-09-29)

The owner adopted the [ZENITH Master Backend Completion Plan](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-master-plan/MASTER_BACKEND_COMPLETION_PLAN.md) and authorized **P0-A1 only** through its first-milestone handoff. Its milestone IDs and dependencies govern the active completion program; the older phase outline below remains historical context. No later milestone is authorized or started by this entry.

**P0-A1: DONE/BLOCKED.** Bounded implementation is complete; full verification is blocked. Before edits, `main` was clean at `619c6a8e949618d1ca9f51d7acd5dac7248968f9`, with no audit drift. Implementation used `astra/p0-a1-executable-baseline`; code candidate is `00b1c9006d098926ea3c56b81207d5ae92721425`.

| Unit | Commit | Implementation and result |
|---|---|---|
| A1.1 | `5e7bf5e` | Gateway injects existing Boards-owned `BOARD_ACCESS_TOKEN` / `IBoardAccess`; GatewaysModule imports BoardsModule and drops the obsolete local access provider. Real access/membership services remain intact. Seven new module/room cases and all 14 retained ordering cases pass. DB-backed tenant/transport certification remains BLOCKED. |
| A1.2 | `87ac364` | Declare/pin `json-logic-js@2.0.5`; package/lock changes only. Clean isolated install and three runtime-expression assertions PASS; no workflow semantics changed. |
| A1.3 | `00b1c90` | Tenant test requires explicit isolated `TEST_DATABASE_URL`, fails when absent, and supplies bypass actor/reason while awaiting the read before restoring scope. Nine tests retained; no missing-infrastructure success branch. Compilation passes; actual DB assertions remain BLOCKED. |

Verification used Node **22.23.2**, npm **10.9.8**, source copies with `.env*` excluded, and synthetic loopback configuration. Existing repository dependencies were left unchanged; clean dependency installation was isolated. Exact expanded commands, working directories, separate stdout/stderr, exit codes, test names and source/lock hashes are in the [P0-A1 evidence report](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a1/EVIDENCE.md) and [command ledger](/Users/kutubuddin/.codex/visualizations/2026/09/27/01a0e2a1-ba6a-7421-a56a-05ac9ced615f/zenith-p0-a1/COMMANDS.md).

- **PASS:** clean `npm ci` (1,569 packages); runtime import/evaluation (3 assertions); `npm run build`; production and all-source `tsc --noEmit`; full unit suite **108 suites / 597 tests, zero failed/skipped**. Each command exited 0. The formerly blocked ordering suite now executes.
- **PASS, bounded:** configured import-boundary rule has zero violations; new module tests initialize actual Boards/Gateways providers with real access and membership services, using repository/cache/workflow fixtures. This is not full AppModule, database/RLS or network-level auth proof.
- **FAIL:** non-mutating ESLint exits 1 with **363 errors / 29 warnings**, versus baseline 372 / 29. No broad lint cleanup or rule suppression was performed; owner **P0-A2**.
- **FAIL / gate BLOCKED:** full E2E exits 1: **2 suites, 10 registered tests fail setup, zero test bodies execute**, zero passed/skipped. Tenant setup requires the absent test database (9 cases). App setup now exposes `AuthModule`'s invalid export of `ACCOUNT_LOCKOUT_POLICY_TOKEN` (1 case), at `backend/src/auth/auth.module.ts:59`. Owner for current-DI repair: **P0-A3.1**; Auth files remain unchanged.
- **FAIL as required / integration BLOCKED:** exact tenant-only run exits 1 with the explicit missing-DB error; 9 setup failures, zero test bodies executed. This confirms removal of false success, not tenant-isolation verification.
- **SKIPPED/pending before merge:** independent access-sensitive review. Complete self-review and `git diff --check` passed. No merge or deployment occurred.

Residual debt and prerequisites: **P0-A3.1** must repair the Auth export composition before actual application tests can boot; **P0-A3.2/P0-E1** must supply isolated PostgreSQL/Redis and migrated-schema proof; **P0-A2** owns remaining lint. The existing synchronized tenant fixture is not RLS proof. Foreign-project membership denial is characterized, but active-organization binding and WS credential/session enforcement remain **P0-C1/P0-B2** debt. `BoardOrderingService` still injects `BoardGateway`; the declared realtime port is not live wiring. No new cycle or authorization abstraction was added.

The master plan recommends **P0-B1** next for bounded security containment, subject to new owner authorization. Source/build/unit preparation is now possible; AppModule-based proof still depends on A3.1 and DB-backed certification on A3/E1. P0-A1 remains **DONE/BLOCKED**, not VERIFIED. Do not begin another milestone automatically or expose the system while critical trust/runtime blockers remain.

---

## 2. Current architectural assessment

The backend is a sophisticated modular NestJS monolith in the middle of a ports/adapters + selective CQRS migration.

The migration is **heterogeneous**:
- several central domains have strong public boundaries;
- other modules still use direct TypeORM dependencies or concrete-service coupling;
- CI/runtime configuration contains inconsistencies;
- some production paths still contain explicit placeholders/TODOs.

The correct strategy is to **finish and normalize** the existing architecture, not restart it.

---

## 3. Current evidence that must be addressed

### Baseline/CI

- Backend `package.json` requires Node `>=22 <23`.
- GitHub Actions currently uses Node `20`.
- CI runs backend lint and unit tests but not a normal backend `npm run build` PR gate.
- Backend lint script currently uses `--fix`, which is unsuitable as a pure CI verification gate.
- CI references `backend/Dockerfile`, but that file is absent on current `main`.
- `docker-compose.yml` also expects `backend/Dockerfile`.
- `package.json` contains `worker:dev`/`worker:prod` scripts pointing at `src/worker.main.ts` / `dist/worker.main`, while `src/worker.main.ts` is absent on current `main`.
- Existing E2E tests need review; the default application E2E test is not sufficient evidence of backend readiness.

### Security/functional placeholders

P0-C3 replaces the policy controller authorization TODO with the owner-approved current `projects:settings` contract and replaces fabricated compliance success with HTTP501. Its local evidence and independent-review status are recorded above. D-04 compliance computation and production qualification remain open.

### Type safety

Current TypeScript configuration:
- enables `strictNullChecks`;
- has `noImplicitAny: false`;
- is not globally strict.

Backend ESLint currently disables `@typescript-eslint/no-explicit-any`.

Therefore “zero any” is a target, not a verified current invariant.

### Architecture migration

Direct TypeORM/application-layer coupling still exists in areas including:
- Search;
- Taxonomy;
- RAG ingestion;
- Workflows and related legacy services;
- Integrations/Webhooks;
- resource/experience/secondary modules.

Projects/Project Templates remain transitional and still contain module-level `forwardRef` coupling.

---

## 4. Module migration matrix

This table is a planning snapshot, not a substitute for re-auditing a module before work.

Legend:
- ✅ strong/established
- ⚠️ transitional or needs targeted audit
- ❌ known migration debt
- `?` insufficient verification

| Domain | Persistence boundary | Public boundary | Cycle state | Functional completeness | Test confidence | Roadmap state |
|---|---:|---:|---:|---:|---:|---|
| Issues | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Boards | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Sprints | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Backlog | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Comments | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Attachments | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Releases | ✅/⚠️ | ✅ | ✅/⚠️ | ⚠️ audit | ? | Audit/maintain |
| Analytics | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Reports | ✅ | ✅ | ✅ | ⚠️ audit | ? | Audit/maintain |
| Notifications | ✅/⚠️ | ✅ | ⚠️ targeted cycle audit | ⚠️ audit | ? | Audit/maintain |
| Email | ✅/⚠️ | ✅ | ✅/⚠️ | ⚠️ known job-id TODOs | ? | Audit |
| Projects | ⚠️ | ✅ | ⚠️ ProjectTemplates cycle | ❌ security-policy blocker | ? | Phase 2 |
| Project Templates | ❌/⚠️ | ⚠️ | ❌ forwardRef cycles | ⚠️ | ? | Phase 2 |
| Workflows | ❌/⚠️ | ❌/⚠️ | ⚠️ | ? | ? | Phase 1 |
| Search | ❌ | ⚠️ | — | ? | ? | Phase 3 |
| Taxonomy | ❌ | ⚠️ | ? | ? | ? | Phase 3 |
| Watchers | ⚠️ | ⚠️ | ? | ? | ? | Phase 3 |
| Revisions | ⚠️ | ⚠️ | ? | ? | ? | Phase 3 |
| Integrations | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 4 |
| Webhooks | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 4 |
| AI | ⚠️ provider abstraction strong; persistence mixed | ⚠️ | ? | ? | ? | Phase 5 |
| RAG | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 5 |
| Resource Management | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 6 |
| User Preferences | ❌/⚠️ | ⚠️ | ❌ template cycle | ? | ? | Phase 6 |
| Onboarding | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 6 |
| Gamification | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 6 |
| Telemetry | ❌/⚠️ | ⚠️ | ? | ? | ? | Phase 6 |

A module must be re-inspected before changing its status to `VERIFIED`.

---

# Phase 0 — Establish a trustworthy baseline

**Status:** NOT STARTED

## Goal

Make `main` trustworthy enough that architecture refactors can be verified instead of guessed.

## P0.1 Runtime version alignment

**Status:** NOT STARTED

Tasks:
- align CI Node version with backend engine requirement (`22`);
- verify npm version compatibility;
- verify `.nvmrc` and documentation are consistent.

Definition of done:
- `npm ci` succeeds using supported version in CI;
- CI and package engine do not contradict each other.

## P0.2 Non-mutating lint gate

**Status:** NOT STARTED

Tasks:
- split lint verification from lint fixing;
- e.g. `lint` should verify, `lint:fix` should modify;
- keep architecture boundary rules active.

Definition of done:
- CI lint fails on violations without changing repository files.

## P0.3 Build gate

**Status:** NOT STARTED

Tasks:
- add backend `npm run build` to pull-request quality gates;
- ensure build runs independently of Docker.

Definition of done:
- every backend PR must compile successfully before merge.

## P0.4 Docker/runtime artifact consistency

**Status:** NOT STARTED

Tasks:
- determine intended backend Dockerfile;
- restore/create it or correct CI/docker-compose paths;
- verify production entrypoint path (`dist/main` vs `dist/main.js`);
- verify worker topology and whether `worker.main.ts` is intended;
- remove dead scripts or restore the worker bootstrap intentionally.

Definition of done:
- backend image builds;
- docker-compose references real artifacts;
- runtime commands match emitted build artifacts;
- worker scripts correspond to real entrypoints or are removed.

## P0.5 Meaningful E2E baseline

**Status:** NOT STARTED

Tasks:
- audit existing E2E tests;
- remove/replace stale generated assumptions;
- establish at minimum:
  - health/app boot;
  - auth protected path;
  - tenant-isolation path;
  - representative project/issue core flow.

Definition of done:
- E2E suite verifies actual ZENITH behavior.

## P0.6 Project security-policy blocker

**Status:** DONE/BLOCKED — owned by P0-C3; independently accepted locally.

Tasks:
- implement real authorization for policy update/read as required;
- implement compliance behavior or intentionally redesign/remove endpoint contract;
- add negative authorization tests.

Definition of done:
- no “any authenticated caller” security hole;
- no fake compliance success payload;
- tests prove access rules.

## Phase 0 exit gate

Required:
- install PASS;
- lint PASS;
- build PASS;
- unit baseline PASS or documented failures resolved;
- critical E2E PASS;
- tenant-isolation baseline PASS;
- backend Docker build PASS.

Only after this gate should broad refactoring continue.

---

# Phase 1 — Workflows architecture

**Status:** NOT STARTED

## Why first

Workflows is central to projects/issues/boards/templates and still follows an older concrete-service + TypeORM-heavy module style.

Cleaning it gives high leverage and reduces downstream coupling.

## P1.1 Characterize workflows

Tasks:
- inventory controllers/services/entities;
- map consumers;
- map workflow status/transition invariants;
- map transaction boundaries;
- add characterization tests before structural changes.

## P1.2 Persistence boundary

Tasks:
- introduce focused repositories/read-model ports;
- move TypeORM queries out of application services;
- retain TypeORM only inside infrastructure adapters.

Do not create one giant `IWorkflowRepository`.

## P1.3 Split responsibilities

Evaluate meaningful capabilities such as:
- workflow definition query/command;
- status catalog;
- transition policy;
- template operations;
- automation execution;
- analytics.

Split only where responsibilities and callers justify it.

## P1.4 Transition policy

Make workflow transition rules explicit and testable.

Possible form:
- transition policy/state-machine service;
- pure rule evaluation where practical.

Do not force the GoF State Pattern if a simpler policy model is clearer.

## P1.5 Public surface

Tasks:
- export contracts/tokens/ports rather than concrete services where practical;
- migrate consumers;
- remove avoidable TypeOrmModule re-export;
- add sealed import rules.

## P1 exit gate

- behavior preserved;
- no application-layer TypeORM for migrated workflow paths;
- transition rules tested;
- consumers use public surface;
- relevant `forwardRef`/deep imports resolved;
- unit/integration/E2E PASS;
- roadmap updated.

---

# Phase 2 — Finish Projects + Project Templates

**Status:** NOT STARTED

## P2.1 Projects persistence completion

Known debt:
- `ProjectQueryService` still needs concrete `Repository<Project>` for tenant repository construction.

Target:
- explicit project read repository/read-model port;
- tenant isolation inside adapter;
- application layer no longer knows TypeORM.

## P2.2 Project key/counter/locking persistence

Move DB-locking/counter mechanics behind persistence ports.

Concurrency uniqueness must remain tested.

## P2.3 Project Templates persistence

Tasks:
- isolate `ProjectTemplate`, `UserPreferences`, `Project` persistence from application services;
- avoid direct cross-domain repository reach.

## P2.4 Break Project <-> Project Templates cycle

Current state includes module-level `forwardRef`.

Resolve based on real transaction/ownership needs.

Do **not** break atomic project creation merely to eliminate `forwardRef`.

Preferred investigation:
- capability ownership;
- orchestration boundary;
- template application as project initialization capability;
- transaction composition.

## P2.5 ProjectTemplates <-> UserPreferences/Sprints cycles

Remove remaining structural cycles through narrow contracts or ownership correction.

## P2.6 Public surface

Reduce concrete service exports.

Expose only stable capabilities.

## P2 exit gate

- no application-layer TypeORM leakage on targeted paths;
- remaining cycles justified or removed;
- template initialization transaction tested;
- tenant isolation tested;
- project authorization tests pass;
- architecture rules added.

---

# Phase 3 — Core collaboration/support boundaries

**Status:** NOT STARTED

Order:
1. Search
2. Taxonomy
3. Watchers
4. Revisions

## P3.1 Search

Target:
- `GlobalSearchReadPort`;
- purpose-built tenant/visibility-aware read model;
- no direct multi-repository ORM orchestration in `SearchService`;
- move generic pagination types to common/shared area if currently owned by an unrelated domain.

## P3.2 Taxonomy

Refactor only around real responsibilities.

Likely capabilities:
- label catalog;
- component catalog;
- issue taxonomy assignment.

Introduce focused persistence ports.

## P3.3 Watchers

Keep architecture lightweight if domain remains simple.

Likely:
`Controller -> Service -> Repository Port`

Do not introduce CQRS unless complexity proves it useful.

## P3.4 Revisions

Clarify:
- audit/revision ownership;
- write path;
- read path;
- tenant visibility;
- relationship to audit logs.

## P3 exit gate

Each module:
- public boundary defined;
- persistence isolated;
- tenant/access behavior tested;
- architecture lint sealed where useful.

---

# Phase 4 — Integrations + Webhooks

**Status:** NOT STARTED

## P4.1 Provider adapters

Separate provider-specific behavior for:
- GitHub;
- Jira;
- Slack;
- Google;
- Microsoft/Teams;
- other existing providers.

Use Adapter/Strategy only where real interchangeability exists.

## P4.2 Token/credential storage

Ensure:
- encryption;
- no plaintext logging;
- no credential leakage;
- narrow storage ports.

## P4.3 External reliability

Define:
- timeouts;
- retries;
- circuit breaking;
- provider failure mapping;
- observability.

## P4.4 Webhook delivery

Define:
- delivery state;
- retry/backoff;
- job id/idempotency;
- signing;
- duplicate expectations;
- dead/failure behavior.

## P4.5 Inbound webhook validation

Validate provider signatures/authenticity where supported.

## P4 exit gate

- external SDK details isolated;
- retry/idempotency tests or verified design;
- secrets protected;
- provider outages do not break unrelated core flows.

---

# Phase 5 — AI + RAG

**Status:** NOT STARTED

## P5.1 Preserve AI provider abstraction

Do not replace a working strategy/provider abstraction simply for consistency.

## P5.2 AI persistence boundary

Move direct ORM usage out of application/guard/orchestration code where present.

## P5.3 Structured output validation

Every structured model output used as application data must be validated/narrowed.

## P5.4 RAG ingestion

Define:
- ownership/tenant scope;
- transaction boundaries;
- idempotent/repeatable ingestion;
- partial failure cleanup;
- document/segment repository ports.

## P5.5 RAG retrieval

Ensure:
- tenant filtering;
- permission filtering;
- no cross-tenant embeddings/context leak.

## P5 exit gate

- provider failures safe;
- persistence isolated;
- output validation enforced;
- tenant tests pass;
- ingestion retry semantics defined.

---

# Phase 6 — Secondary modules

**Status:** NOT STARTED

Domains:
- Resource Management;
- User Preferences;
- Onboarding;
- Gamification;
- Telemetry;
- remaining secondary modules discovered by audit.

Use the **lightest valid architecture**.

Do not apply complex CQRS to simple domains.

For each:
1. characterize;
2. isolate persistence/external infrastructure;
3. fix cycles;
4. narrow exports;
5. add boundary lint where valuable;
6. verify.

---

# Phase 7 — Type safety and architecture enforcement

**Status:** NOT STARTED

This phase happens after central migrations so strictness does not derail feature completion.

## P7.1 Production `any` reduction

- inventory `any`;
- eliminate high-risk architecture/security casts first;
- forbid new explicit `any` in production code;
- allow targeted temporary suppressions only with explanation.

## P7.2 TypeScript strictness

Increase strictness incrementally.

Possible sequence:
- `noImplicitAny`;
- `strictBindCallApply`;
- additional unsafe lint rules;
- eventually `strict` if feasible.

Each step must be its own bounded migration.

## P7.3 Architecture lint

Expand restrictions:
- no cross-module deep imports for sealed domains;
- no application-layer `@nestjs/typeorm`/`typeorm` imports in migrated modules;
- no concrete service imports across sealed boundaries.

## P7.4 Remove migration escape hatches

Only when no longer needed:
- remove unnecessary raw TypeORM exposure;
- remove transitional compatibility exports;
- remove obsolete adapters/comments.

---

# Phase 8 — Functional completeness audit

**Status:** NOT STARTED

Architecture completion does not imply product completion.

Repository-wide audit for:
- `TODO`;
- `FIXME`;
- `Not implemented`;
- fake success responses;
- sentinel values such as `-1`;
- empty catch blocks;
- swallowed errors;
- incomplete queue job IDs;
- disabled security checks;
- dead endpoint branches;
- unhandled provider paths.

Every finding must be classified:
- implement;
- remove;
- intentionally unsupported;
- defer with explicit reason.

No silent leftovers in critical production paths.

---

# Phase 9 — Production-readiness audit

**Status:** NOT STARTED

## P9.1 Database

- migrations reproducible;
- indexes reviewed against critical queries;
- connection pool settings reviewed;
- transaction isolation/locking hot paths reviewed;
- backup/restore documented.

## P9.2 Redis/BullMQ

- queue persistence;
- retry/backoff;
- dead/failure visibility;
- worker concurrency;
- graceful shutdown;
- multi-instance scheduling safety.

## P9.3 ClickHouse

- ingestion reliability;
- schema/migration strategy;
- retention;
- OLTP/OLAP ownership clarity.

## P9.4 Storage

- S3/MinIO permissions;
- signed URL behavior;
- upload limits;
- malware/content scan behavior;
- orphan cleanup.

## P9.5 Security

- auth/session/token revocation;
- tenant isolation;
- RBAC/CASL;
- CSRF;
- rate limiting;
- webhook verification;
- secrets;
- audit logs.

## P9.6 Observability

- Pino structured logs;
- correlation IDs;
- OpenTelemetry traces;
- metrics;
- queue metrics;
- health checks;
- alertable failure signals.

## P9.7 Load/performance

Measure:
- API latency;
- DB slow queries;
- search/report performance;
- WebSocket fanout;
- queue throughput;
- AI/provider latency.

Optimize measured bottlenecks.

Do not introduce microservices merely because load testing exposes a slow query.

---

# Phase 10 — Microservice decision checkpoint

**Status:** NOT STARTED

This is a decision checkpoint, not an automatic migration phase.

Evaluate only after production-like evidence exists.

For each candidate domain, score:
- independent scaling need;
- failure-isolation benefit;
- deployment independence;
- stable domain boundary;
- data ownership independence;
- distributed transaction pressure;
- operational readiness;
- measured bottleneck.

Possible candidates:
- AI/RAG execution;
- file processing;
- notifications/email;
- webhook delivery;
- integrations;
- search;
- analytics ingestion.

Project-management core remains together unless evidence strongly justifies decomposition.

Outcome may legitimately be:

`DECISION: remain modular monolith`

That is a successful architecture decision.

---

## 5. Standard milestone record template

Use this for each completed milestone.

```md
### <Milestone ID> — <Name>

Status: VERIFIED

Scope:
- ...

Changed:
- ...

Architecture decisions:
- ...

Verification:
- `npm run lint` — PASS
- `npm run build` — PASS
- `<relevant tests>` — PASS
- tenant isolation — PASS/N/A
- architecture boundary check — PASS

Residual debt:
- none / ...

Next:
- ...
```

---

## 6. Rules for changing this roadmap

- Do not mark status from memory.
- Do not rewrite history to make the project look cleaner.
- Keep discovered debt visible until resolved.
- Add new phases only when existing phases cannot logically contain the work.
- Prefer updating an existing milestone over creating dozens of tiny roadmap items.
- Verification evidence must be concrete.
- If code changes invalidate a prior status, downgrade it.

This roadmap is the durable hand-off state for the project.

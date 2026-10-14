# P0-C4 acceptance record

Accepted locally 2026-10-14: **P0-C4 DONE/BLOCKED — INDEPENDENTLY ACCEPTED**.
The one fresh independent reviewer returned **SAFE TO ACCEPT AS P0-C4 DONE/BLOCKED**
on the exact executable below. Final owned teardown is complete. Production
qualification remains blocked; this is not VERIFIED. The filename retains the
milestone start date and this record covers continuation through October 14.

## A. Starting Git state

The checkout began clean on `main` at
`eba415a7a5662a1d119f0192ed1ebbb53986d15f`, with one worktree at
`/Users/kutubuddin/Downloads/Zenith`. Accepted C3 executable
`eff5dfe412c0133d2a852af3124625372825d943` was an ancestor; backend
`0490ac19009a2df7b65bdb290b1d75d245378e82` and source
`5eb2d4739d39f20e6e3a1b0eef196d6696c9df72` matched. The new neutral branch is
`p0-c4-sensitive-visibility`. Local `origin/main` was C2 documentation commit
`d1e5af0adcc92a7681b1ba77cc4333384aa622b4`; no remote publishing claim is made.
[STARTING_GIT.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/STARTING_GIT.json) and [STARTING_PROCESSES.txt](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/STARTING_PROCESSES.txt) retain initial commands/state.
Owner changes were not discarded.

## B. Requirements and decisions

The [owner C4 handoff](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/OWNER_HANDOFF.txt), AGENTS.md, requirements, architecture, roadmap, accepted
C1/C2/C3 evidence and B2/B3 contracts govern this work. Applicable requirements
are BR-001/003/220/240/300/310/503/511/903. Standalone master-plan Sections T/U/V
were not found; the handoff's explicit Q/UNIT/INT/E2E/SEC/CONC/RETRY gates and
final T/U/V reporting requirements are used and this absence is disclosed.
D-03 remains actual membership plus persisted `projects:settings` for policy
GET/PATCH, with no administrator override. D-14 has no provider/data/consent
approval. D-19 gives no SYSTEM/global/background authority. C2 protects trusted
application SQL execution, not arbitrary SQL using stolen/shared credentials.

## C. Readiness inventory

[FROZEN_SCOPE_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FROZEN_SCOPE_R1.json), numbered pre-edit addenda 2–12 and the R9 clarification
map changes to C4 obligations. [SCOPE_AUDIT_R33.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/SCOPE_AUDIT_R33.json) records 91 manifested paths,
zero unmanifested paths, zero snapshot mismatch and no dependency/migration
changes. The design was committed separately. The executable shares the existing
C3 primitive across all four workstreams; it was committed atomically after gates.
[RELEASE_BOUNDARY_MATRIX_R33.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/RELEASE_BOUNDARY_MATRIX_R33.json) records fourteen focused release surfaces,
142 actual direct operation/counter/order records and 28 actual HTTP responses.
Its channels cover JSON, streams/downloads, Redis, search counts, RAG, notifications,
WebSockets, email, webhook, background work, diagnostics and provider calls.
Native trace `released=true` means the call returned; void completion does not
prove transmitted content. Payload checks and explicit adapter/frame counters
determine actual release. A focused inventory is not execution of every route.

## D. Before-fix characterization

[BASELINE_RELEASE_PROBES_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/BASELINE_RELEASE_PROBES_R1.json) retains original outcomes. Own cold board read
worked, but general cache construction failed and no real warm entry existed.
Same/foreign private board requests denied. Original mixed search hit a rank
pagination SQL error; that failure is not an authorization pass. Default report
permission denied; no invented default grant was used to manufacture a report
leak. Forged team capacity returned an unscoped placeholder. Same-org private
RAG reached a recorded embedding attempt; foreign RAG denied. Missing organization
consent allowed. Actual notification persistence and the recording delivery port
both accepted a recipient after committed project removal. Original external
network attempts were zero. [STATIC_ANONYMOUS_BEFORE_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/STATIC_ANONYMOUS_BEFORE_R20.json) separately proves
an existing synthetic private file was anonymously served with HTTP 200 under
`/uploads`, before Nest authorization guards.

## E. C4.1 cache architecture

The installed CommonJS `opossum` constructor was emitted through an incompatible
default import. A namespace import fixes the actual runtime constructor. The
breaker now runs the current action argument and uses the current invocation's
fallback, avoiding first-caller capture. Two real-opossum unit cases pass; no
dependency replacement or B3 admission-cache relaxation occurred. Board URL-only
controller caching was removed. Canonical board cache keys bind organization,
actual project and board, with a five-second TTL and board tags. Cached project
summaries likewise bind actual organization/project. A shared canonical projection
is released only after fresh current authority and actual ownership checks.

## F. Real warm-cache evidence

The final actual AppModule/Redis test returns three nonempty authorized cards.
Its key is `boards:<org>:<project>:board:<board>:slim`; the evidence retains exact
values. Delegated board/card read counts are `[1,1]` after cold population and
remain `[1,1]` after the second read. The application role is `zenith_c2_app`.
Earlier R12 observations watched the wrong duplicate DI instance and were not
accepted as warm proof. Final tests observe every actual token binding; the
independent duplicate module registrations remain explicit architectural debt.
An acknowledged SET alone was never treated as a warm hit.

## G. Cache revocation safety

Current `boards:view` and `issues:view` precede cache access; cached scalar shapes,
board/column/status/issue ownership and active issue state are checked before
release. Same-org A2 and foreign B1 deny. Removed/downgraded readers and same-role
grant removal deny while the warmed entry remains present. Transferred/archived
children, expiry and corrupt payloads become misses and recompute safely. Real
DEL failure cannot resurrect authority. General-cache-only failure can recompute
with current PG authority; unavailable authority and shared Redis admission outage
remain unavailable. Reconnect recovers. A real SET overlaps committed removal;
final release denies with zero protected bytes. This is an application scheduling
barrier, not a PostgreSQL row-lock proof. TTL is not the revocation boundary.

## H. C4.2 search isolation

Existing PostgreSQL full-text queries receive current allowed project sets before
rows and counts are computed and paginated. Returned active issues/projects and
the allowed sets are rechecked before output. The demonstrated joined-rank
pagination defect is repaired narrowly using offset/limit and a deterministic ID
tie break. Result caching was removed; directory results are current self only.
The mixed A1/A2/B1 corpus includes archived rows. Authorized A1 IDs/titles and
true count/pagination remain; private IDs/titles and archived entries are absent.
The existing endpoint has no facet/snippet/highlight contract, so those are not
invented or claimed executed. No general search infrastructure extraction occurred.

## I. Search stale-data behavior

Old unrestricted Redis search content is ignored. Current membership removal,
actual ownership transfer and stale vector/document relationships cannot grant
access from candidate metadata. Current persisted source state supplies authority;
stale text is not final authority. Query/permission failure does not return old
unrestricted cached data. Private vector and mixed RAG retrieval are contained
under D-14 rather than enabled for testing.

## J. Report visibility

Reports use current actual project/sprint authority and `reports:view` plus
`issues:view`; exports require `reports:export`. Every included issue/sprint/epic
child is query-scoped to its actual project, excluding archived children.
Prepared velocity/burndown retains actual selected sprint IDs, including automatic selection; epic results retain actual epic IDs. The direct query and every final export permission revalidate those same persisted sources, including active issue state. These internal bindings never appear in rendered CSV/JSON and are not freshly reselected. Unsafe reusable aggregate cache output was removed because stale child counts
cannot be validated from the cached scalar result. Poisoned old report cache
does not alter recomputed totals. The synthetic issue breakdown contains exactly
three A1 tasks; an A1 epic includes one own story and thirteen points while a
foreign child is excluded. Own report/CSV positives work. Wrong actual project,
missing target and revoked preparation deny before export formatting or bytes.
Default canonical feature grants were not broadened; test reader roles are explicit.
CSV/JSON shapes remain unchanged; source bindings are internal. The shared cache
infrastructure is trusted, and malicious cache writers are outside this local claim.

## K. Resource management

Granted project forecast/ROI paths resolve the actual persisted project and
recheck `resources:view` before prepared output. The synthetic project forecast
positive returns its owned `{synthetic:2}` resource need. Personnel/team/global
capacity, assignment, conflict, skill and date projections have no approved reader
contract, so their direct methods return explicit unavailable before data reads
or mutations. Registered forged user/team/date requests deny. Scheduling and
optimization algorithms remain unchanged; unavailable readers are not completed
resource products and no organization-admin visibility was invented.

## L. Streams/downloads

Final export release rechecks reports:view, issues:view and reports:export after preparation; velocity/burndown also require current sprints:view. Direct sprint queries recheck actual sprint IDs and grants after data preparation. Every necessary reader grant is repeated before protected bytes;
the controller sets download headers only after successful export preparation.
`StreamableFile` now passes unchanged through the general transform interceptor;
the prior JSON wrapper caused a real authorized-stream 500. Stream tests exercise
authorized bytes, early destroy/cancellation and prepared-then-revoked zero-byte
denial. Attachment metadata is reauthorized before the local jailed file stream.
A discarded signed-URL call was removed; the local route signs zero capabilities.
Actual HTTP proves authorized local download 200 and foreign/revoked denial before
content/disposition. Anonymous `/uploads` returns 404 even for a present private
file after removal of the static mount. Shared/public avatar readers need policy
qualification; previous anonymous avatar URLs are unavailable. Existing remote
attachment download remains unsupported. New private report-link issuance is
contained. Previously issued external URLs are not retroactively invalidated.

## M. C4.3 RAG/document ownership

C3 typed target resolution now includes document and document-segment. Resolution
walks the real segment→document→project chain, not caller project IDs or vector
metadata. Internal source validation accepts real authorized own documents and
segments and denies same-org private/foreign sources, wrong-document segments,
deleted parents, ownership transfer and stale relationships. The actual retrieval
product remains unavailable under D-14; no private generated context is released.

## N. D-14 AI containment

Consent guard, RAG controller, retrieval/ingestion, semantic/contextual/project
RAG, briefing/resource AI, provider aggregate and concrete OpenAI/Groq/Gemini/
OpenRouter/Cohere entry points contain unapproved work before calls. Availability
and health do not enable or probe providers; no fallback returns fake provider
success. Configured synthetic SDK credentials are present during tests, and both
embedding and generation recorder attempts are zero. Direct adapter tests also
record zero fetch attempts. Actual registered RAG HTTP is 501 `AI_UNAVAILABLE`.
This is privacy containment, not accepted generation/provider product functionality.

## O. Consent failures

Absent/revoked/unknown approval and the old organization `aiEnabled` boolean never
grant D-14 authority. No consent schema or provider/region allowlist was invented.
The approval boundary is unconditionally unavailable while D-14 is unresolved,
including delayed/private paths; consent lookup failure cannot become allow.
Ordinary C3 document/project authority lookup failure remains unavailable. Already
transmitted external content cannot be retracted, and no such claim is made.

## P. C4.4 watcher/recipient authority

One notifications-local mapper uses C3's current active recipient, same-org
membership, persisted grants and actual project plus every supplied known resource
reference. It adds no weaker checker, recipient impersonation or SYSTEM scope.
Recipients are deduplicated and checked before staging, after persistence and at
actual release. Current subscription is required for watcher contexts. Malformed,
deleted/private/foreign targets and inactive/downgraded/removed recipients are
excluded; authority outages do not turn into permission. Inbox rows/cursors are
filtered with current authority, protecting hidden row IDs and cursor metadata.
The positive notification records one eligible recipient and one actual port
attempt. Provider acceptance is not claimed. Existing watcher event channels had
no downstream consumer and still do not; end-to-end watcher delivery is not claimed.

## Q. Queue and fanout timing

An actual BullMQ job is admitted before membership removal and resumed after
removal commits. It completes with explicit `skipped`/dispatch unavailable,
zero protected adapter attempts and no SYSTEM scope. Replay also attempts zero.
A persisted notification overlap records save committed→recipient removal
committed→adapter skipped. Real gateway selection overlaps removal and records
socket lookup→removal committed→current recipient checked→no frame. A room label
is not authority; intended socket user and real B2 access credential are rechecked.
ACK denial cannot resurrect fallback. Admission, persistence, port attempt,
provider acceptance and delivered completion are distinct outcomes.

## R. Retry and concurrency

Cache population, report preparation, notification persistence, awaited socket
selection and actual queued replay have explicit executed order records. Cache/
report overlaps release zero protected bytes; pending recipient/queue/replay release
zero adapter attempts. Watcher removal invalidates a real Redis digest stage;
trusted individual-context positive flush persists once, while background flush
remains unavailable. Legacy generic/report email and webhook jobs attempt zero
composition/signing/transport. Legitimate token-link delivery retries twice through
a local recorder; real provider acceptance and exactly-once delivery are not
claimed. These are application barriers and actual queue delay, not distributed
atomicity or retroactive withdrawal of bytes already sent.

## S. Quality gates

Node 22.23.2 and npm 10.9.8 are used. Official non-mutating lint, build,
typecheck, all-source typecheck and discovery each exit 0. Full UNIT/composition/
INT/affected/broader results use the SAME immutable `author-r33` inputs.
[AUTHOR_GATES_R33.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/AUTHOR_GATES_R33.json) records every exact command, exit, log and timestamp.
Lint has five inherited warnings plus one typed test Job-argument warning, zero
errors. No new production any, blanket suppression, compiler weakening or TODO.

The older temporary dependency directory became incomplete during continuation.
It is preserved under a dated incomplete path; its compatibility path resolves to
an exact locked offline reinstall of 1,569 packages, with installation scripts
and network disabled. Native Argon2 and required modules load; final gates pass.
Repository package/lock hashes stay unchanged.
[DEPENDENCY_REBUILD_VALIDATED_R32.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/DEPENDENCY_REBUILD_VALIDATED_R32.json) retains the details.

One earlier all-body-pass INT run exited 1 when unchanged accepted-C3 hourly
AccessRuleCleanupService invoked outside tenant context. That failure is retained
in [INHERITED_CRON_RUNTIME_R29.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/INHERITED_CRON_RUNTIME_R29.json); no scheduler was suppressed or modified.
Final clean runs exit naturally. `git diff --check` passes.

## T. Unit/composition evidence

UNIT 141 suites/934 passed; composition 2 suites / 7 passed. Every accepted C3 UNIT 913 and
composition 7 instance is retained as a multiset, not a set that hides duplicates.
Twenty-one unit cases cover real breaker construction, per-invocation fallback,
configured-provider denial, recipient checks, private diagnostic redaction and
stream identity. Existing capacity/report-composer/provider/background tests keep
their original identities and use stronger unavailable/no-effect expectations.
[TEST_IDENTITY_RETENTION_R33.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/TEST_IDENTITY_RETENTION_R33.json) records zero missing or skipped identities.

## U. Real integration/security

Full migrated PostgreSQL+Redis INT 9 suites/256 passed, retaining all 215 accepted
C3 instances and adding 41 C4 groups. Actual PG17/pgvector uses non-owner
`zenith_c2_app`; setup/migration and fixture-only preparation are separate.
Live catalog comparison retains 84 tables, 79 RLS tables, 316 exact policy
expressions, 330 runtime grants, 16 fixed helpers, two migrations, zero runtime
memberships, no ownership/SUPERUSER/BYPASSRLS. No schema or migration changes.
[FINAL_CATALOG_PARITY_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FINAL_CATALOG_PARITY_R34.json) compares with accepted C3, not just counts.
The executable matrix retains actual outputs, SQL role, Redis key/value and
call counters, after-state and ordering. No failed SQL/500/missing fixture counts
as a security pass. Earlier failed iterations remain immutable.

## V. E2E

Affected actual AppModule 5 suites/128 passed, retaining all 116 C3 identities.
Twelve C4 cases exercise board cold/warm/revocation, same/foreign resource denials,
mixed search count/page, report download, contained team/personnel reads, RAG
zero-call refusal, inbox revocation and attachment/static file boundaries.
Broader 8 suites/135 executes 133 passing and only two inherited failures: D1
OAuth authorization redirect returns 500 instead of 302, and D2 integration
creation returns encrypted credential content. Those source paths are unchanged.
All 123 broader identities are retained; zero skipped or runtime-error suites.
B2's five credential revocations now first receive a real authorized project-bound
notification, then replay through the real registered gateway. C1 uses a scoped
fixture `projects:view` role and awaits actual room restoration before teardown.
Original fixture/lint/socket/teardown failures remain recorded, not relabeled debt.

## W. Preservation

B1 SAML containment, B2 credential/session invalidation, B3 admission/cache/CSRF,
C1 tenant/current-context and required audit, C2 trusted-SQL RLS and C3 actual
target/current grants remain covered by retained official suites. D-03 policy
rules and D-19 transactional privileged Session receipt behavior are unchanged.
No production default role grants, SYSTEM/global authority, dependency updates,
RLS rewrites, security-test deletions, accepted history rewrites, push, main merge,
deployment, D1/D2 correction or C5 work occurred.

## X. Source and Git provenance

Main remains the exact accepted C3 documentation commit
`eba415a7a5662a1d119f0192ed1ebbb53986d15f`. The neutral checked-out branch is
`p0-c4-sensitive-visibility`; one worktree remains at the original repository path.
The final documentation-only HEAD, clean status, full local branch list and
accepted-history ancestry are recorded in [FINAL_GIT_RECEIPT_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FINAL_GIT_RECEIPT_R34.json). No main
integration, remote push, deployment, rebase, amendment or accepted-history rewrite
occurred.

C4 commits are retained without replacement:

| Purpose | Exact commit |
|---|---|
| Readiness/design | `ce2556c338b322520a03ae78cd1448df07e63d99` |
| Initial implementation; original rejected evidence retained | `d2f16f6cea0190a4f4227f3d69bf77794e707ff0` |
| Prepared reader-grant and deletion-metadata correction | `12b63ab7270ae7dcd0a4d24007ee85cb2be53aa5` |
| Actual prepared sprint binding correction | `cf8990dec4e3f9353d2df5fe2069757213a305e4` |
| Final executable: actual prepared epic binding correction | `f486e01f2d3c8c55388f5309322d654c335e327d` |

Accepted executable backend tree:
`a369e69e25ebc3a0fd616f7ab73966502fc930ef`.
Accepted production-source tree:
`8f873d71bb55cc9b50aeacba9f3098dda0bd4a2a`.
All 1,290 immutable `author-r33` backend inputs match committed blobs in
[EXECUTABLE_PROVENANCE_R33.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/EXECUTABLE_PROVENANCE_R33.json); the independent reviewer separately matches
source and scope. The final documentation commit changes only the five frozen
documentation paths and retains both trees exactly. Its exact SHA is in the
external Git receipt, avoiding a self-referential commit claim in this document.

Every C4 commit has author and committer
`Kutubuddin-Rasel <raselvai257@gmail.com>`. There are no unwanted attribution
trailers or tool/model names in new commit messages. Earlier accepted commits,
main and all historical/backup branch references remain unchanged.

## Y. Independent acceptance

One fresh context `c4_fresh_security_acceptance` independently inspects the exact
executable, all 30 owner categories, frozen scope, real evidence and owned fixtures.
It is separate from the implementation context. No second reviewer or broad
review cycle was started after corrections.

The initial executable received **FIX REQUIRED BEFORE ACCEPTANCE**. R1's real
probes reproduced F1: 257 CSV bytes after removing reports:view or issues:view
while reports:export remained. F2 disclosed two hidden notification IDs/count
in unbound deletion frames. Original R1 evidence and hashes remain immutable in
[C4_INDEPENDENT_SECURITY_REVIEW_R1.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/C4_INDEPENDENT_SECURITY_REVIEW_R1.md). Pre-edit R10 repeats all reader/export
permissions at final release and contains deletion push while retaining cleanup.
R2 reproduced F3: automatic prepared sprint transfer yielded 118 velocity/71
burndown CSV bytes after transfer to private A2. Pre-edit R11 retains the actual
selected sprint identities. R3B reproduced F4: epic transfer disclosed direct
metadata and 153 CSV bytes; pre-edit R12 retains actual epic identities and
rechecks active ownership at release. R3's initial disposable TypeScript fixture
error executed zero cases and is not a security verdict. Earlier rejected code
commits, test identities, assertions, failures and evidence hashes remain intact.

[C4_INDEPENDENT_FOCUSED_RECHECK_R2.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/C4_INDEPENDENT_FOCUSED_RECHECK_R2.md) and
[C4_INDEPENDENT_FOCUSED_RECHECK_R3.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/C4_INDEPENDENT_FOCUSED_RECHECK_R3.md) retain the original later verdicts.

R4 independently replayed the original findings on
`f486e01f2d3c8c55388f5309322d654c335e327d`: 4 suites / 8 registered test identities,
covering 14 underlying lifecycle cases, all pass. Every original grant/source
race denies with zero protected render/bytes; deletion cleanup emits no frames.
No assertion was weakened or skipped. Independent full INT is 9 suites / 256
passed; affected AppModule E2E is 5 suites / 128 passed, both with zero pending
identities/runtime errors and natural exit 0. Independent pristine lint and
all-source types pass; catalog, source, multiset retention and unchanged old
evidence hashes match. The first official attempts included reviewer-owned files
and were correctly refused by manifest/lint checks; these failed attempts are
retained, followed by passing pristine reruns.

Exact verdict: **SAFE TO ACCEPT AS P0-C4 DONE/BLOCKED**.
[C4_INDEPENDENT_SECURITY_ACCEPTANCE_R4.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/C4_INDEPENDENT_SECURITY_ACCEPTANCE_R4.md) contains all 30 assessments and limits.
[REVIEWER_FOCUSED_R4.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/REVIEWER_FOCUSED_R4.json), [REVIEWER_INT_R4B.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/REVIEWER_INT_R4B.json), [REVIEWER_AFFECTED_R4.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/REVIEWER_AFFECTED_R4.json),
[REVIEWER_SOURCE_PARITY_R4.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/REVIEWER_SOURCE_PARITY_R4.json) and [REVIEWER_EXECUTED_RETENTION_R4.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/REVIEWER_EXECUTED_RETENTION_R4.json) retain
independent executions. The same context closes category 30 against the final
Git/documentation/teardown receipts in [C4_INDEPENDENT_FINAL_RECEIPT_R5.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/C4_INDEPENDENT_FINAL_RECEIPT_R5.md).

After reviewer use closed naturally, final read-only catalog parity still matches
accepted C3 exactly in [FINAL_CATALOG_PARITY_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FINAL_CATALOG_PARITY_R34.json). Application PG/Redis
client counts are zero before removal; observer connections close in finally.
[TEARDOWN_CONNECTION_CLOSURE_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/TEARDOWN_CONNECTION_CLOSURE_R34.json) and [FINAL_TEARDOWN_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FINAL_TEARDOWN_R34.json) show all 123
recorded child PIDs absent, only the two exact owned containers and their empty
labeled network removed, ports 52315/52317 refusing connections, and the same
three unrelated containers running. No forceExit or unrelated process/container
termination was used. All evidence, backup refs and dependency artifacts remain.

## Z. Final milestone status and next action

**P0-C4 DONE/BLOCKED — INDEPENDENTLY ACCEPTED**. Local implementation and bounded
security acceptance are complete; production qualification and the policies below
remain open. No new milestone or integration is started.

Single next action: obtain explicit owner authorization for local fast-forward
integration of the exact documentation-complete C4 HEAD into main. The full SHA
is in [FINAL_GIT_RECEIPT_R34.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4/FINAL_GIT_RECEIPT_R34.json) and the handoff response.

## Unresolved debt

| Item | Current boundary / remaining work |
|---|---|
| D-14 / P5 | Provider/data/consent approval absent; private AI/RAG unavailable, not completed generation |
| D-19 | Operational authority, retention and audit policies remain owner work; accepted Session receipts preserved |
| D-24 | Global production boundary qualification incomplete |
| SYSTEM/global jobs | Private notification/email/webhook/snooze/digest dispatch unavailable without approved current principal/audience |
| D1/D2 | Unchanged OAuth redirect and encrypted credential response defects; two broader E2E failures |
| Disabled C3/C4 features | Compliance/template bootstrap/global analytics/aggregate suggestions/organization-role writes remain contained; personnel/team readers and anonymous avatar assets need policy |
| Watchers/transport | Existing watcher events unconsumed; unbound deletion sync unavailable while DB cleanup/inbox refresh work; local recording-port success is not confirmed external delivery |
| Signed downloads | New report capability issuance contained; previously issued external URLs not retroactively revoked; remote attachment downloads remain unsupported |
| Role provisioning | Synthetic custom reader grants prove enforcement, not approved canonical default feature grants |
| Session compatibility | Supplemental Session-ID contract remains qualified by accepted B2/C1 evidence |
| Production DB/topology | Credentials, TLS, pooler/failover, production runtime roles and rollout unqualified; shared-credential arbitrary SQL may change tenant setting |
| Remote CI/deployment | No remote CI, image packaging, frontend gates, push or deploy qualification in C4 |
| Architecture | Existing duplicate module/event registrations and direct search TypeORM remain later debt |
| Legacy scheduled cleanup | Unchanged hourly AccessRuleCleanupService has an unhandled missing-tenant denial; no approved global principal and no C4 scheduler fix |
| Later milestones | C5 and later not started; no broad search/vector/resource algorithm rewrite |

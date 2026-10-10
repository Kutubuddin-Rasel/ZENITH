# P0-C3 — Local A–Z evidence record

**P0-C3 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** Corrected executable eff5dfe passed author gates and the same fresh reviewer’s focused acceptance. Initial rejection remains immutable. This is local scoped acceptance; it is not VERIFIED or production readiness.

## A. Starting Git state

Clean main/HEAD/origin/main `d1e5af0adcc92a7681b1ba77cc4333384aa622b4`, one worktree, read-only fetch passed. Neutral branch `p0-c3-target-authorization` descends from that exact C2 base; all 12 starting historical refs remain. Human Git identity: Kutubuddin-Rasel <raselvai257@gmail.com>. [STARTING_STATE.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/STARTING_STATE.json)

## B. Definition of Ready

The four authoritative documents, C3.1/.2/.3, D-03/D-04/D-19 and accepted B2/B3/C1/C2 contracts were inspected before edits. Original route/design/affected-file freeze and numbered pre-edit addenda remain. Baseline 135 UNIT suites/894 instances passed using the accepted dependency artifact; stale owner node_modules was preserved. Real baseline reproduced unauthorized policy lazy insertion and same-org super-admin workflow read; initial member-removal probe denied and is not claimed an exploit. [READY_MANIFEST.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/READY_MANIFEST.json) and [BASELINE_REPRODUCTIONS_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/BASELINE_REPRODUCTIONS_R2.json)

## C. D-03 owner decision

**Approved directly by the owner:** current membership in the actual project plus persisted `projects:settings` for both GET/PATCH. ProjectLead has the seeded grant; custom roles need it explicitly. Ownership or administrator titles provide no separate override. [D03_OWNER_APPROVAL.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/D03_OWNER_APPROVAL.json)

| Actor | Own project GET/PATCH | Other project GET/PATCH |
|---|---|---|
| Current canonical ProjectLead | Allow | Deny without membership/grant |
| Owner/project administrator/editor title or custom role | Require current membership and explicit settings grant | Same rule; title grants nothing |
| Canonical Developer/QA/Designer/Viewer/Guest | Deny by default | Deny |
| Organization administrator/super-administrator label | Require actual membership/grant; no override | Deny without that authority |
| Non-member, removed/suspended/inactive actor | Deny | Deny |
| Foreign organization actor | Deny | Deny |

## D. D-04 decision

Unresolved. No compliance controls, scores, thresholds, certifications or freshness policy invented. An authorized request is explicitly unavailable; unapproved actors fail authorization first.

## E. D-19 boundary

Accepted C1 PostgreSQL required receipts remain authoritative: actual actor/action/target/scope/reason/lifetime/operation identity, committed before privileged data release and in the same transaction as privileged mutation. Existing same-tenant Session admin requires current persisted administrator authority; Session/Organization receipt targets add no schema or new global authority. SYSTEM/emergency/cross-tenant grants remain unapproved; production retention/readers/recovery/allowlists/rollout remain open.

## F. Frozen scope

146 changed backend paths and five allowed documents, each in the original freeze or pre-edit addenda. Initial executable contained128 backend paths; reviewer corrections add bounded policy atomicity, analytics/suggestion/mapping admission and fixture repairs (addenda12–15). Two earlier C1 prerequisites are Invite varchar parent comparison and a shallow scoped Release/IssueRelease/Issue detail read. No migration, dependency, compiler, default-grant or global framework change; no security provider substitution in real AppModule gates. The Ready plan lists every backend path. [SOURCE_SCOPE_PROTECTED_PARITY_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/SOURCE_SCOPE_PROTECTED_PARITY_R20.json)

## G. Registered guard graph

AuthCoreModule global JwtAuthGuard precedes PermissionsGuard; actual decorator-specific admission remains. Current trusted CLS identity is checked against persisted active User. Actual registry has 492 routes; 304 permission-declared handlers,320 registered explicit contracts/322 source contracts (two CLI handlers are unregistered). Unknown/mismatched protected declarations deny; projects:edit normalizes to projects:update. Inventory distinguishes21 public,151 existing admission,10 explicit authenticated-only,202 typed-target,64 contained and44 other bounded contracts. Existing admission is not certification of C4 search/RAG visibility. The project-policy guard remains unmounted. [FINAL_REGISTERED_ROUTE_MATRIX_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_REGISTERED_ROUTE_MATRIX_R20.json)

## H. C3.1 persisted resolution

25 project-owned typed target kinds plus template authority resolve fixed persisted parent relationships through the non-owner C2/RLS connection. All supplied references must belong to one actual project, including both issue links/transition statuses, workflow/rule/execution parents, board/status columns, revision entity and attachment parents, and suggestion->issue. Missing/malformed/deleted/corrupt/foreign/conflicting parents deny; lookup failure is 503. Closed mutation fields cannot replace the authorized row/parent. No universal params.id project inference, caller actorRole or arbitrary bootstrap grant.

## I. Same-organization negatives

Actual A1/A2 share an organization with separate current memberships. A1 lead succeeds on A1; A2 resources and forged A1 claims deny 403 before effects. Resolver groups and representative direct project/member/issue/workflow/rule/report/export/revision/bulk-column actions pass. New analytics, suggestion review and persisted GitHub mapping negatives also pass. Tenant equality is never treated as project membership.

## J. Foreign-organization negatives

B1 targets deny through current target/tenant authority and unchanged C2 RLS. Retained HTTP anti-enumeration uses403/404 without foreign contents. Foreign Session administration remains denied even with an administrator label.

## K. Caller-controlled parameters

Generic workflow IDs use their actual project. Forged query project IDs, conflicting route issue/project, action-context issue/sprint/bulk parents, revision parent and corrupt multi-parent attachments deny. Supplied identity/project/actor replacements cannot redirect typed writes. GitHub A1 remapping of a persisted A2 link denies and preserves the row. Nested Board PATCH columns are403; typed column commands remain available.

## L. Non-HTTP entry points

Affected direct commands/queries use the same current target authority before persistence/cache/network effects. Source inventory has 644 methods / 221 authority calls is not an executed case count. Plain project creation atomically inserts a server-ID project plus canonical lead membership; foreign owner rolls back. Invitation acceptance locks/proves pending invitation/current inviter and shares status+membership transaction. Template bootstrap returns501 before effects. Analytics queries check project/sprint before cache; suggestion create/read/review checks its actual issue; mapping read/write/delete checks actual project and current mapping parent. [FINAL_CALLER_METHODS_R19.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_CALLER_METHODS_R19.json)

## M. Policy GET

Transport and direct boundary require current projects:settings before policy access. Unauthorized absent-policy GET leaves actual count 0; authorized GET returns compatible nonpersisted defaults with nullable identity/timestamps and inserts 0 rows. Only explicit authorized PATCH creates policy state.

## N. Policy PATCH

Canonical/custom-role matrix, non-members, admin labels, foreign/inactive actors and real membership removal/downgrade pass through AppModule. Trusted actor stamps updatedBy; supplied identity/parent fields cannot redirect writes. F1 correction projects only the ten supported policy fields into the existing scoped unique-slot upsert. Disjoint PATCH preserves already-committed 2FA and notification changes; simultaneous first edits create one policy row and retain both fields. No stale complete-row save remains.

## O. Compliance response

Authorized GET /projects/:id/security-policy/compliance returnsHTTP 501 in the existing error envelope: statusCode501, error Not Implemented, message `COMPLIANCE_UNAVAILABLE: Compliance criteria have not been approved (D-04)`, timestamp/path/method and optional requestId. No totalMembers/compliantMembers/violations. Unapproved actors fail authority first.

## P. Role/cache revocation

Admission rereads active membership, role existence/hierarchy and current PG grants. Warm cache cannot admit removed/downgraded/null/deleted-role/inactive/revoked-parent-grant actors. Actual strict Redis errors, corruption, disconnect/reconnect, ACL DEL refusal and failed acknowledgements are 503; PG SELECT refusal is 503. PATCH DEL refusal returns503 after stronger PG state commits; fresh policy query returns that state. General data-cache `opossum_1.default is not a constructor` degrades to direct computation and remains C4 debt. Acknowledged raw Redis snapshots and real cache call-count assertions prove rejection before cache access; successful general-cache hits are not claimed.

## Q. Real concurrency

Five real overlap groups: independent PG uncommitted membership DELETE overlaps authority SELECT, then fresh request denies after commit; independent stale-grant Redis writer overlaps PG revoke, then separately booted App process denies; stale policy cache writer overlaps PATCH/DEL, fresh read retains stronger PG state; an actual AppModule scheduling barrier holds one applyPatch before its delegated database write while a disjoint edit commits; releasing the held call preserves both settings; known Integration-row blocker holds two physical appPG writers, then one mapping wins and incompatible remap denies with one row. Barriers record order, connections/PIDs and final rows. First-PATCH Promise.all also proves one row/both fields, not a separate physical-barrier claim. Already-authorized in-flight work is not retroactively cancelled. [FINAL_SEC_CONC_MATRIX_R19.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_SEC_CONC_MATRIX_R19.json)

## R. Privileged audit

Project super-admin override removed. Unapproved organization-role/global analytics/SYSTEM operations deny or 501. Existing same-tenant Session admin positive has actual target-bound committed receipt; ordinary owner positive does not require privilege receipt. Non-admin/foreign-admin deny, and real required-audit INSERT refusal rolls back privileged Session mutation. Fire-and-forget telemetry never substitutes acceptance. Optional notification failure is sanitized; recipient/delivery reliability stays C4.

## S. Q / UNIT / DISC

Supported Node22.23.2/npm10.9.8. Official npm run lint/build/typecheck/typecheck:all/test:discovery all exit0; lint has five inherited warnings. Full `npm test -- --runInBand`:136 suites/913 passed, 0 skipped; all 894 inherited instances plus 19 new. Two duplicate UNIT path/name instances are counted with multiplicity. Composition 2/7 passes with a narrow synthetic business fixture; actual security gates use real authority. No skipped/deleted tests or new production any/suppressions. Exact input hashes justify retained passing build/typecheck/UNIT/INT runs after later test-only repairs. [AUTHOR_FINAL_GATES_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/AUTHOR_FINAL_GATES_R20.json), [ACCEPTED_IDENTITY_RETENTION_R21.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/ACCEPTED_IDENTITY_RETENTION_R21.json), [GATE_INPUT_PARITY_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/GATE_INPUT_PARITY_R20.json)

## T. Real integration topology

Official npm run test:integration: 8 suites/215 passed, 0 skipped; all 130 inherited+85 C3 bodies. Owned tmpfs zenith-c3-r1-20261010: PostgreSQL17 loopback64633/Redis7.4 loopback64631, synthetic only. Subject AppModule uses zenith_c2_app NOSUPERUSER/NOBYPASSRLS with no ownership/memberships. Fixture preparation zenith_fixture and migration owner zenith_c2_owner are separate from subject credentials. Unchanged two migrations, synchronize false. Catalog parity:84 physical tables/79 protected,316 exact policy expressions,330 app grants,16 helpers, separated roles. [INTEGRATION_R19.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/INTEGRATION_R19.json) and [FINAL_CATALOG_PARITY_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_CATALOG_PARITY_R20.json)

## U. Security matrix

[FINAL_REGISTERED_ROUTE_MATRIX_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_REGISTERED_ROUTE_MATRIX_R20.json) records each registered route/action/input/ownership/guard/caller and explicit C4 qualifications. [FINAL_SEC_CONC_MATRIX_R19.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_SEC_CONC_MATRIX_R19.json) contains 57 execution records: 25 typed resolver groups prove actual A1 allow/A2 deny/B1 deny/forged-parent deny; seven committed revocation types, real outages/corruption/closed DTO effects, specific analytics/suggestion/mapping actions and real overlaps. Per-kind resolution uses projects:view; specific mutation/read actions are distinct tests. This reusable-boundary plus representative owning-action evidence does not claim492 fully executed route combinations. Default seeds do not grant every feature action; absent grants deny pending owner provisioning.

## V. E2E and broader characterization

Affected official real AppModule selection: 4 suites/116 passed, 0 skipped; all 78 accepted C2 identities+38 C3 bodies. Actual identity/policy roles, removal/downgrade, workflow actions, analytics/suggestion/link admission, forged targets and retained B2/B3/C1/C2 HTTP/WS regressions pass. Broader official E2E executes 123:121 pass, only unchanged D1 OAuth redirect302->500 and D2 credential-field disclosure. No D1/D2 repair or external provider exchange. [AFFECTED_E2E_R21.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/AFFECTED_E2E_R21.json) and [BROADER_E2E_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/BROADER_E2E_R20.json)

## W. Security preservation

B1 SAML containment retained in full UNIT; B2 credential invalidation/B3 admission and shared-state races retained in affected E2E/full INT. C1 tenant scope, required audit and real parents preserved; C2 runtime/migration separation, transaction-local context and79/316 RLS unchanged. Thirteen protected inputs are hash-identical to accepted C2. Shared application credentials with arbitrary SQL can forge tenant GUC; C2 protects trusted application execution, not arbitrary SQL injection/stolen credentials.

## X. Commits and provenance

Initial executable `d955cecc607ccebc808cb0db7a637a53af60c7f9` remains in history with its rejection. Corrected executable **`eff5dfe412c0133d2a852af3124625372825d943`**, backend tree **`0490ac19009a2df7b65bdb290b1d75d245378e82`**, production tree **`5eb2d4739d39f20e6e3a1b0eef196d6696c9df72`**. All1279 candidate-r20 input SHA256 hashes equal committed bytes and gate input snapshots. Author/committer both Kutubuddin-Rasel <raselvai257@gmail.com>; no attribution trailers. Main remains exact C2 base; no amend/rebase/history rewrite/push/merge. The final documentation-only HEAD, clean worktree and unchanged executable trees are recorded in FINAL_GIT_STATE.json in the evidence directory; the final commit is outside this document to avoid a self-referential SHA. [CANDIDATE_PROVENANCE_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/CANDIDATE_PROVENANCE_R2.json)

## Y. Fresh independent review

One genuinely fresh context reviewed initial d955cecc across all 23 categories and independently reran INT 203/203, affected E2E 105/105, lint/all-source types/catalog/provenance. It reproduced F1 disjoint policy PATCH reverting committed 2FA and F2 same-org analytics disclosure (HTTP/direct). Its initial **FIX REQUIRED BEFORE ACCEPTANCE** verdict remains in C3_INDEPENDENT_REVIEW_R1.md.

The same context inspected the bounded correction/connected callers and accepted exact executable `eff5dfe412c0133d2a852af3124625372825d943`. Fresh independent runs: INT 8/215, affected E2E 4/116, reviewer-owned F1 and F2 probes, lint/all-source types and catalog, all natural exit0/no skips. It verified all 1,279 committed/snapshot/workspace hashes, 623 indexed artifacts/prefixes, 13 protected inputs and 12 historical refs. F1/F2 are closed; adjacent suggestion/GitHub cases pass. The policy overlap is an AppModule scheduling barrier before delegated write; mapping overlaps prove physical PG lock waits/blockers. The reviewer did not repeat UNIT/build/discovery/composition/broader E2E; it checked exact author gate evidence and matching input hashes. All 17 reviewer children are absent. Exact final verdict: **SAFE TO ACCEPT AS P0-C3 DONE/BLOCKED**. [C3_INDEPENDENT_FOCUSED_RECHECK_R2.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/C3_INDEPENDENT_FOCUSED_RECHECK_R2.md)

## Z. Current status and next action

**P0-C3 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** Scoped C3.1/.2/.3 implementation, real author gates and the genuinely fresh independent acceptance are complete. D-03 is approved. Deliberately contained endpoints remain unavailable; D-04 computation, D-19 operating policies, D-24, production credentials/topology/TLS/pooler/failover, remote CI/deployment, SYSTEM/global jobs, Session-ID compatibility and unchanged D1/D2 remain open. General cache/search/RAG/recipient work and later milestones are deferred. No VERIFIED claim, main integration, push or deployment.

Single recommended next action: owner authorizes integration of the accepted C3 branch into local main. This task does not perform it or begin C4.

## Retained failures and teardown qualification

All failed attempts remain append-only. Earlier fixture/version/UUID/Redis/constructor failures and R8–R13 corrections are retained. One failed R3 owned Jest process needed positively identified SIGTERM (FAILED_R3_PROCESS_CLEANUP.json); no passing run uses forceExit. Reviewer F1/F2 probes remain failed security evidence. R14–R19 include test typing, mapping-observer and invocation failures: raw PG query text truncates before FOR UPDATE, so final observer identifies actual Lock wait plus the known blocker PID rather than that suffix. An early observer-permission inference was corrected explicitly. R19 HTTP assertion/CSRF and synthetic dependency failures were repaired without weakening security. R20 affected gate had one socket hang-up before a response; identical source R21 full repeat passed 116/116. A source-audit diagnostic falsely matched the English word any in a retained UNIT comment; corrected audit excludes spec files and matches type syntax. Identity set inventory deduplicated two names; final Counter evidence preserves894 exact instances. No failed request, unavailable cache or invalid fixture is counted as security success. Final teardown is complete: exact owned containers 1d1d88d89993/dcb63c896450 and their network removed; loopback64633/64631 refuse connections; all 121 recorded host child PIDs absent; no application PG/Redis clients remained before removal; three unrelated containers preserved. [FINAL_TEARDOWN_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_TEARDOWN_R20.json) and [TEARDOWN_CONNECTION_CLOSURE_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/TEARDOWN_CONNECTION_CLOSURE_R20.json). Evidence/snapshots are retained. No additional orphan kill was needed.

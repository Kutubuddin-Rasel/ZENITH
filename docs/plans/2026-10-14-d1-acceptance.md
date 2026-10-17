# P0-D1 implementation and independent acceptance

**P0-D1 DONE/BLOCKED — INDEPENDENTLY ACCEPTED** (2026-10-18).

The same fresh independent reviewer accepts the exact corrected executable below.
The final same-context receipt records documentation parity and owned teardown.
This is bounded synthetic local acceptance, never VERIFIED or production qualification.

## A. Initial Git state

The clean C4 branch `p0-c4-sensitive-visibility` was at exact accepted documentation
HEAD `d32a2bc9c9a456d4ed391abae327cad30afdf7e1`; local main was accepted C3
`eba415a7a5662a1d119f0192ed1ebbb53986d15f`. Only the primary repository worktree
was present. Configured human identity is Kutubuddin-Rasel <raselvai257@gmail.com>.
No unrelated owner changes, matching active mutation process or Git lock was found.
STARTING_GIT.json and REMOTE_AND_PROCESS_PREFLIGHT.json retain commands and results.

## B. C4 integration

Accepted C4 executable `f486e01f2d3c8c55388f5309322d654c335e327d` and documentation
HEAD have identical backend `a369e69e25ebc3a0fd616f7ab73966502fc930ef` and production
source `8f873d71bb55cc9b50aeacba9f3098dda0bd4a2a`; only the declared five documents
differ. Accepted ancestry and independent R4/R5 receipts were checked. Local main
fast-forwarded exactly to `d32a2bc9c9a456d4ed391abae327cad30afdf7e1`, with no new
merge commit or rewritten accepted history. Fresh integration-time fetch found
origin/main `d1e5af0adcc92a7681b1ba77cc4333384aa622b4`, an ancestor. No push occurred;
CI/protection and later remote changes are unqualified. C4_MAIN_INTEGRATION.json.

## C. D1 branch

`p0-d1-inbound-callback-authenticity` starts at exact accepted C4. Readiness/design
commit is `7c3744c314f717548f8daef255bfdcd0f7725ac2`. D1 remains on its branch;
main remains C4. No push, deployment, history rewrite or later milestone started.

## D. Authoritative requirements

AGENTS.md, requirements BR-002/003/006/401/410/800, architecture and roadmap govern.
The owner handoff supplies the D1 objective and Q/UNIT/INT/E2E/SEC/CONC completion
contract. Standalone master-plan D1/D2/F4 cards and sections T/U/V were absent in
the authoritative repository; no replacement product rule was invented. D-17 has
no new approval and global D-24 remains unresolved. The existing integration
creator rule requires a current persisted same-tenant super administrator; it does
not create an unaudited project or cross-tenant override. B2 invalidation, B3
admission, C1 scope closure, C2 non-owner RLS, C3 target authorization, C4 visibility,
E1 migrations and approved bounded D-19 remain intact.

## E. Registered callback inventory

| Flow | Actual path/method | Admission and authenticity | Tenant/effect | Replay/retry disposition |
|---|---|---|---|---|
| Ordinary initiation | GET `/api/integrations/oauth/:type/authorize` | B2 JWT and current persisted creator; configured provider URL; HttpOnly browser proof | Current server actor/org; store receipt | Ten-minute maximum, also capped by original JWT deadline |
| Ordinary callback | GET `/api/integrations/oauth/:type/callback` | Public only here; opaque one-use state, cookie proof, configured binding, provider code exchange; current B2/C3 again | Receipt tenant in fresh bounded CLS; one integration create | One consume; exchange failure requires new initiation |
| OAuth configuration | GET `/api/integrations/oauth/:type/test-config` | Existing JWT protected; presence flags and configured URLs | No credentials returned; no callback effect | No state completion |
| App initiation | GET `/api/integrations/github-app/setup` | Current B2/C3 creator; configured App identity | Receipt actor/org; installation URL | Initial one-use state |
| App callback | GET `/api/integrations/github-app/callback` | Public; browser/state; second App user authorization with S256; current actual installation/repository/user provider proof | Existing active non-legacy own persisted mapping only; refresh metadata | Both states one-use; original deadline retained; unknown/foreign/disabled mapping denied |
| App webhook | POST `/api/integrations/github-app/webhook` | Public; exact-byte SHA256 HMAC, required configured secret, known event, delivery UUID, App source for ping | No global principal or tenant dispatch | Authenticated read-only ping200 processed:false, digest duplicate classification; business events501 |
| Canonical Stripe | POST `/billing/webhook/stripe` | Public; original Buffer, required endpoint secret, real Stripe SDK and supported signature/timestamp | No financial dispatch or global principal | Authentic event501 until D-17/F4; no false acknowledgment |
| Registered legacy billing | POST `/billing/webhook` | Existing JWT admission retained | Explicit501 before effects | Direct BillingService entry uses canonical verification/containment |
| Six legacy integration paths | POST `/api/integrations/{github/webhook,slack/webhook,slack/command,slack/interactivity,jira/webhook,trello/webhook}` | Existing JWT retained; no new Public exemption | Explicit501 before any dispatch | No claimed enabled provider delivery |
| Obsolete Stripe aliases | POST `/organizations/webhook/stripe`, `/api/billing/webhook/stripe` | Unregistered404 | No effect | No alias added |
| SAML callback | POST `/auth/saml/callback/:configId` | B1 public containment503 retained | No identity/provisioning effect | D-02/P6-13 unresolved |

Actual AST registration is retained in SOURCE_AUDIT_R6.json. Outbound webhook
management routes are administration of outgoing deliveries, not inbound provider
callbacks. No global prefix or version prefix changes were made.

## F. Frozen changed-file manifest

FROZEN_SCOPE_R1.json declares 38 original exact paths/hashes/obligations before
production edits. FROZEN_SCOPE_ADDENDUM_R1.json predeclares the additional registered
legacy billing controller/service and its direct-entry unit test before editing.
No undeclared file changed. SOURCE_AUDIT_R6.json retains actual changed 35 paths
and hashes; its AST comparison limits IntegrationController changes to the nine
callback methods, and legacy BillingService behavior changes to handleWebhook.
No dependency, lockfile, migration, database runtime, B1/B2/B3/C1/C2/C3 source or
accepted C4 unrelated method was changed. Exact changed-file list is appended below.

## G. Baseline reproductions

The unchanged baseline UNIT934/934 passes with local socket permission. The
sandbox-only first attempt failed 35 listener bodies; those are retained permission
failures, not security evidence. Broader unchanged E2E133/135 fails only D1/D2.
BASELINE_CALLBACK_PROBES_R1.json records 29 native actual-App cases: missing GitHub
signature/secret admitted200, short malformed signature500, missing installation
state produced a false connected redirect, and ordinary initiation500. Unsigned
forged installation state could reach a provider recorder, but existing C1 context
rejection prevented observed persistence. No cross-tenant exploit is fabricated.
Wrong full signatures/body/secret were already400; signed ping was already200.
Canonical Stripe original bytes were already200: its parser prefix covered the
actual route, so no historical wrong-path defect is invented. Altered bytes400 and
obsolete alias404 were already safe. The additionally discovered registered legacy
billing path was401 without JWT/400 with JWT because parsed JSON reached the SDK;
LEGACY_BILLING_BASELINE_R1.json records unchanged billing after-state. Original
failed alias-loader/fixture-wrapper probe attempts count as zero security cases.

## H. GitHub webhook authenticity

Exact original raw Buffer is limited to1MiB. Configured App secret is mandatory;
strict sha256=64hex framing and fixed-size constant-time comparison reject malformed
signatures without length exceptions. Raw JSON parses before protected handling;
no parsed object is reserialized for HMAC. Missing signature401, malformed401,
wrong secret401, altered bytes401, wrong App source400 and unsupported event400
all preserve state. Business events501 before any tenant/global lookup or dispatch.
GitHub's HMAC has no authenticated event timestamp: no freshness guarantee beyond
provider protocol is claimed. Duplicate ping digest accounting is read-only and
not a durable business receipt or exactly-once remote delivery guarantee.

## I. GitHub installation state

A selected installation number is untrusted. Current creator initiation stores
opaque256-bit state and a browser-proof hash. The setup redirect consumes the
first receipt, requires an existing active non-legacy mapping in the initiating
tenant, and mints a second receipt for App user authorization without extending
the original deadline. S256 binds code exchange. Provider user-token endpoints
prove actual configured App access, repositories and sender identity; provider
failure never falls back to empty metadata or a connected redirect. A one-use
verified metadata continuation binds the current actor/org and a retained copy
of actual provider metadata; forged/direct/reused continuations cannot write.
A different supplied installation cannot substitute for the receipt target.

## J. OAuth initiation

Five supported flows remain GitHub, Slack, Jira, Google Workspace and Microsoft
Teams, with existing google/microsoft aliases. Existing current creator authority
is reread from PostgreSQL; ordinary readers403. Initiation uses a real B2 access
credential; retained state stores validated claims, not usable access/refresh JWTs
or provider tokens. Authorize/callback URLs come from explicit configuration;
Host/X-Forwarded and requested redirect/tenant claims cannot select destinations.
PKCE applies to GitHub and Microsoft; no universal Google/Slack/Jira claim. Jira
code exchange uses its documented JSON contract. App OAuth credentials are distinct
from ordinary GitHub OAuth credentials. Configuration failure is unavailable.

## K. OAuth callback

Only callback routes are narrowly public. State shape, browser proof, provider,
operation, configured callback/return URI, deadline and applicable verifier are
checked; a GET preview can reject but only the atomic consumed value authorizes.
The same B2 credential's current JTI, password version, session, active user,
organization and current persisted creator are checked before provider work and
again before persistence. Optional unrelated bearer credentials cannot replace
the initiating actor. Fresh CLS binds only the trusted receipt actor/tenant and
closes/revokes on completion/cancellation. The existing non-owner connection and
RLS remain in effect. Transport timeout/rejection/malformed response returns safe
400/503, no provider/private text, no credentials/code/state in errors or redirect.
A provider consent denial consumes once and returns only configured oauth_denied.

## L. Original D1 failure

The actual inherited failure assigned req.session.oauthState although bootstrap
installed no Express-session middleware. It was not a provider failure. D1 replaces
that broken operation state with the existing strict Redis/B2 contracts, not a
second login/session identity. The original redirect test name and302 assertion
remain; its fixture now uses the already-required current creator authority, with
an explicit ordinary-reader403 negative. Both original OAuth identities pass.
No 302 is fabricated without storing an authentic initiation.

## M. Stripe canonical ingress

Actual route is `/billing/webhook/stripe`, without an API or version prefix.
Dedicated raw parser runs before general JSON,1MiB, inflate:false; original bytes
are required. Controller checks MIME. No JSON.stringify fallback. Real installed
Stripe SDK verifies version1 signatures; exact supported timestamp framing and
an absolute300-second tolerance reject stale/future/malformed messages. Verification
requires the webhook secret, not a usable Stripe API credential. Authentic original
bytes reach honest501 F4 containment; invalid bytes400, missing configured secret503,
wrong MIME400, compression415, oversize413. No financial dispatch.

## N. Legacy Stripe ingress

Unregistered historical organizations and incorrectly API-prefixed paths remain404.
The separately registered `/billing/webhook` retains JWT protection and now501
before effects. Its direct BillingService entry delegates the same strict verifier
and refusal, so no second legacy financial dispatcher can bypass containment.
Private old financial handlers remain deferred F4 code and are unreachable from
these two callback entries. Checkout/portal/invoice methods are unchanged.

## O. Provider/tenant ownership

Own A and own B actual App provider proofs refresh only their matching persisted
mapping; A selecting B's installation denies before exchange. Changed second-step
installation401; inactive mapping committed while profile verification is held403,
without reactivation. Wrong configured App/id/suspension/provider metadata reject.
There is no global installation uniqueness constraint and no approved global
principal. Consequently callback-based new mapping provisioning is unavailable;
D1 cannot prove that an unknown installation belongs to no foreign tenant through
ordinary scoped queries. No global bypass, role promotion or arbitrary user/org
provisioning is introduced. This limitation is intentional and requires separate
approved ownership provisioning before enabling new App connections.

## P. State-store failures

Strict Redis Lua returns and deletes a finite-TTL receipt atomically. Missing state
401; corrupt/no-TTL503; expired state401. A disconnected actual application Redis
client denies503, then a ready reconnect recovers; this is a physical connection
failure, not a mock/null replacement. Closing the actual application PostgreSQL
pool after initiation denies503 before provider exchange; consumed state replays401
after reinitialization. Real observed SQL role is zenith_c2_app, separated from
fixture/schema-owner observation. Required unavailable authority never becomes allow.

## Q. Replay/concurrency

Overlapping ordinary callbacks consume one receipt, perform one exchange and one
own integration create; winner302/loser401. Overlapping installation callbacks have
one exchange and one own metadata update,302/401, with foreign mapping unchanged.
Provider/profile barriers hold preparation while owner-fixture committed inactive,
role removal, organization reassignment or installation disable changes; resumed
operations deny before save. Actual client HTTP destruction is observed at server
response close before exchange resumes: scope revoked, no write, replay401. Two
identical signed pings race to one first receipt and one duplicate, no business
processing. These are local admission/ordering results, not distributed atomicity
or retroactive rollback of an already-authorized effect after its last check.

Independent F1 exposed a later race after the provider/profile checks: a stale
full-entity save could restore an installation after a real authenticated disable
committed. The original candidate and FIX REQUIRED review remain retained. The
correction reads and locks the actual mapping inside the existing tenant transaction,
checks the current active/account/non-legacy binding under that lock, and saves
only metadata. The exact-row actual SQL-boundary regression fails the original
executable (callback302 after disable200) and passes the correction (callback403,
disable preserved). No activation, credential or unrelated field is copied back.

## R. Side-effect boundaries

Unsigned/invalid/mismatched/revoked callbacks produce no protected mutation.
Financial state, usage-ledger counts and integration state are observed in both
tenants on the final HTTP/INT runs. Provider transport is recording-only; no live
provider call or registration. Signed financial and account-wide events receive501
while D-17/F4 or tenant authority is absent; they are never acknowledged as completed.
One browser-proof cookie allows the latest initiated browser flow; a superseded
flow safely requires reinitiation. Failed code exchange consumes state and requires
new initiation. No generic remote exactly-once or durable billing acceptance claim.

## S. Quality gates

Node22.23.2/npm10.9.8 and exact locked accepted C4 dependency artifact are retained.
On immutable correction-r14, official lint/build/typecheck/typecheck:all/test:discovery
all exit0. Lint has six inherited warnings (CSRF test, existing outbound webhook
service, workflow engine, accepted C4 integration fixture). No compiler/lint bypass.
AUTHOR_GATES_R14.json records exact commands, exits, hashes and source parity.
Earlier failed type, assertion-guard, Redis recovery fixture and formatting runs
remain retained and do not count as accepted gates.

## T. Full unit/composition

UNIT145 suites/1024 passed, preserving all 934 accepted C4 identities and adding 90.
Composition2 suites/7 passed, all 7 identities retained. No pending/skipped/todo or
runtime-error suite; no forceExit. Current required discovery discovers145 unit,
2 composition,10 integration and9 E2E suites with manifest ownership intact.

## U. Real PostgreSQL/Redis integration

Full official INT10 suites/288 passed: all 256 C4 identities retained plus32 D1.
Only synthetic owned PG17/pgvector and Redis are used; subject current_user and
session_user are zenith_c2_app, with no elevated membership/bypass flags. Owner is
fixture setup/observation only. Exact roles/members/tables/grants/helpers/migrations
and all policy names/commands/using/check expressions equal accepted C4:84 tables,
79 protected/mixed RLS tables,316 policies,330 grants,16 helpers,2 migrations.
No synchronize/migration/dependency rewrite. CATALOG_PARITY_R2.json and the fresh
independent REVIEWER_CATALOG_R3.json retain exact parity.

## V. Actual AppModule E2E/SEC

Complete supported E2E9 suites/172 bodies:171 pass; only unchanged D2 credential
response fails. Actual affected subset within that complete run is7 suites/167,
all passed, retaining all 128 C4 affected identities and both inherited OAuth tests.
This is executed subset extraction, not a separate affected command. No empty or
skipped body, no runtime-error suite. EXECUTED_SECURITY_MATRIX_R14.json retains 69
actual D1 HTTP/INT cases with real statuses, role, after-state, counters and ordering.
The provider recorder validates synthetic client/provider/callback/PKCE binding;
it establishes local protocol handling, not actual provider acceptance.

## W. Preservation

All prior E1/A3/B1/B2/B3/C1/C2/C3/C4 refs and accepted history remain unchanged.
Full retained unit/integration/affected identities prove exercised preservation,
including SAML containment, current token revocation, strict admission, transaction
scope/RLS, target authorization, D-19 audit and C4 outbound data visibility. Protected
source byte comparison and exact catalog parity are retained. Optional ClickHouse
loopback refusal, old enum deprecation and contained notification background logs
remain visible, not silently suppressed. Remote CI, front-end tests and Docker-image
qualification were not run or claimed under this owner scope.

## X. Commits and provenance

Original executable `581754fd8560ff2af25cbd75f459a34e518cddc6` and its initial failed
review are preserved. Corrected executable `29540e197feb9a087c651bf0c80e7f2f8ccd4373`
is its direct child; backend `324c76997f873d18b9d85a5e2cf2cf9fa9cb4967`, production
source `804efaf2ec59e308db73065c5a6f2ca1af50acaa`. CODE_PROVENANCE_R2.json records
exact ancestry, human metadata, immutable corrected gate inputs and clean state.
Only the handler and two regression/unit files changed in the bounded correction.
The exact documentation HEAD, its sole executable parent, final backend/source
parity and clean branch are recorded in FINAL_GIT_STATE_R1.json and the independent
D1_INDEPENDENT_FINAL_RECEIPT_R3.json. Only the five predeclared documentation paths
change after executable acceptance. No AI/tool
author/committer/co-author/generated-by trailer, amend/rebase, accepted-history
replacement, push or D1 main merge.

## Y. Independent review

The one fresh context initially returned FIX REQUIRED BEFORE ACCEPTANCE on
581754fd8560ff2af25cbd75f459a34e518cddc6. D1_INDEPENDENT_SECURITY_REVIEW_R1.md
contains all 32 initial dispositions; REVIEWER_PROVENANCE_R1.json independently
checks all 1,299 input hashes, exact C4 ancestry/trees, scope and raw gate hashes.
Its 44 passing independent records precede F1: an exact mapping's authenticated
PUT disable committed200, then stale callback save returned302 and restored active.
REVIEWER_PROBES_R2.json and its failed natural exit remain retained. R1's earlier
wrong-target attempt is a harness failure, never counted as F1 evidence.
The author reproduced F1 independently in CORRECTION_BEFORE_R12.json before
editing production. The SAME fresh context then returned **SAFE TO ACCEPT AS
P0-D1 DONE/BLOCKED** for exact corrected executable 29540e197feb9a087c651bf0c80e7f2f8ccd4373,
in D1_INDEPENDENT_SECURITY_ACCEPTANCE_R2.md. All 32 owner categories are covered.
REVIEWER_PROBES_R3.json contains 46 passing independent records and no new finding:
the original 44 successful probes rerun plus both actual SQL lock orderings.
When disable commits before the mapping lock, callback403 preserves inactive and
unchanged metadata. When callback holds the lock first, PostgreSQL independently
shows the disable waiting on Lock/transactionid; callback302 then disable200 leaves
the mapping inactive. No scheduling wrapper fabricates a persistence/authorization
result. The independent reviewer also freshly executes complete UNIT 145/1,024,
INT 10/288, lint and all-source types, all naturally exit0, and observes exact C4
catalog parity. It inspects the author build/discovery/composition/full E2E evidence;
it does not claim those were independently rerun. REVIEWER_PROVENANCE_R4.json checks
all 1,299 committed input hashes, inherited identity retention and original artifact
hashes. Final same-context receipt closes only documentation/provenance and teardown;
no second reviewer or author self-certification replaces this independent context.

## Z. Final status and next action

**P0-D1 DONE/BLOCKED — INDEPENDENTLY ACCEPTED.** No VERIFIED claim.

REVIEWER_CONNECTION_CLOSURE_R3.json observes no other PostgreSQL or Redis clients;
its observers close naturally. REVIEWER_PROCESS_CLOSURE_R3.json proves all nine
recorded reviewer child PIDs absent. Final author/reviewer gates exit naturally,
without forceExit, and no source-snapshot Node process remains. FINAL_FIXTURE_TEARDOWN_R1.json
verifies ownership labels and removes only the two exact disposable containers
from project zenith-d1-r1-2134bdad3b and their one empty project network. Both
loopback fixture ports (56058/56059) refuse connection. The three unrelated Kori
container IDs, images and running states are identical before and after cleanup.
PostgreSQL/Redis test data were disposable tmpfs; no owner data, unrelated container,
backup, evidence, dependency artifact or historical branch was removed.

Current checkout is p0-d1-inbound-callback-authenticity at the documentation HEAD
recorded in FINAL_GIT_STATE_R1.json; clean status, exact corrected backend/source
trees and main at C4 are independently closed in D1_INDEPENDENT_FINAL_RECEIPT_R3.json.
No push, D1 main merge, deployment, live provider call or D2 work occurred.

Single next action: owner authorize a separate exact accepted D1 documentation-HEAD
fast-forward into local main after inspecting the final receipt. This handoff stops
at that boundary.

## Debt and qualification matrix

| Owner/boundary | Remaining qualification |
|---|---|
| D2 / BR-401 | Existing integration credential response still exposes encrypted material; broader secret/key/error/refresh handling deferred; sole broader E2E failure retained |
| D-17 | No approved new durable delivery or exactly-once guarantee |
| F4 | Durable billing receipts/retry/reconciliation; both financial callback entries contained |
| Installation ownership | New App mapping provisioning unavailable pending approved cross-tenant-safe ownership authority; existing active mapping refresh only |
| D-24 | Synthetic local evidence only; staging/production topology not approved |
| D-19 | Existing bounded audit gates preserved; production operational policy remains open |
| SYSTEM/global jobs | No new principal or global event/job authority; business webhook dispatch contained |
| Session ID | Current B2 user_sessions lifecycle preserved; broader unified Session-ID compatibility remains unqualified |
| D-14/provider enablement | No live OAuth/webhook/email/billing/AI provider calls or credential qualification |
| C2 threat limit | Arbitrary SQL with shared application credentials can change the PostgreSQL tenant setting; trusted execution boundary, not stolen-credential/SQL-injection immunity |
| Production/remote CI | Credentials/topology/pooler/failover/TLS/CI/protection/deployment unqualified |
| D3 and later | Not started by this handoff |

## Executable changed-file appendix

The 35 paths below are the exact C4-to-corrected-executable difference. A/M means
added/modified. The frozen manifests supply the pre-edit obligations and hashes;
[accepted source manifest](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/ACCEPTED_SOURCE_MANIFEST_R1.json) supplies final SHA-256 values.

| Change | Path | D1 obligation |
|---|---|---|
| M | [backend/src/billing/billing.controller.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/billing/billing.controller.ts) | Explicitly contain registered authenticated legacy inbound Stripe route; no new Public or parser alias |
| A | [backend/src/billing/billing.service.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/billing/billing.service.spec.ts) | Real SDK authenticity and no direct-service effects for legacy ingress |
| M | [backend/src/billing/billing.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/billing/billing.service.ts) | Centralize direct legacy webhook verification/containment before any old billing dispatch; preserve checkout/portal/invoices |
| M | [backend/src/billing/controllers/stripe-webhook.controller.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/billing/controllers/stripe-webhook.controller.ts) | Stripe HTTP: exact original Buffer only; no JSON reserialization fallback |
| A | [backend/src/billing/services/stripe-webhook.service.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/billing/services/stripe-webhook.service.spec.ts) | Stripe: original bytes, supported signatures/timestamps/config and zero business effects |
| M | [backend/src/billing/services/stripe-webhook.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/billing/services/stripe-webhook.service.ts) | Stripe: actual SDK signature/strict timestamp; honest D17/F4 containment before financial effects |
| M | [backend/src/cache/interfaces/cache.interfaces.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/cache/interfaces/cache.interfaces.ts) | State: extend house strict security-store contract with atomic one-use consumption |
| M | [backend/src/cache/providers/redis-security-store.provider.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/cache/providers/redis-security-store.provider.spec.ts) | State: preserve existing primitives and test consume/failure |
| M | [backend/src/cache/providers/redis-security-store.provider.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/cache/providers/redis-security-store.provider.ts) | State: real atomic consume with TTL and unavailable/corrupt refusal |
| M | [backend/src/common/filters/http-exception.filter.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/common/filters/http-exception.filter.ts) | Prerequisite: trusted body-parser client errors and sanitized inbound callback diagnostics, no broad D2 cleanup |
| M | [backend/src/common/logging/sensitive-request.util.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/common/logging/sensitive-request.util.spec.ts) | D1 diagnostics: callback and provider error canaries |
| M | [backend/src/common/logging/sensitive-request.util.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/common/logging/sensitive-request.util.ts) | D1 diagnostics: callback code/state/query suppressed by existing house serializer/filter |
| M | [backend/src/configure-application.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/configure-application.ts) | Raw HTTP: exact canonical Stripe parser before JSON; obsolete legacy parser removed; limits/encoding |
| M | [backend/src/integrations/controllers/integration.controller.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/controllers/integration.controller.ts) | GitHub HTTP: trusted installation receipt; mandatory signature; legacy/unapproved ingress explicit containment, no broad public exemption |
| M | [backend/src/integrations/controllers/oauth.controller.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/controllers/oauth.controller.ts) | OAuth HTTP: guarded initiation; narrowly public state-authenticated callback; safe transport/approved redirect |
| M | [backend/src/integrations/integrations.module.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/integrations.module.ts) | Wiring: existing Auth/Cache contracts and bounded callback services |
| A | [backend/src/integrations/services/callback-state.service.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/callback-state.service.spec.ts) | State: expiry/nonce/binding/record corruption and no unauthorized consume |
| A | [backend/src/integrations/services/callback-state.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/callback-state.service.ts) | State: opaque purpose/provider/actor/session/tenant/redirect/browser-bound receipts; no second session identity |
| A | [backend/src/integrations/services/github-app.service.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/github-app.service.spec.ts) | Installation: recorder-only real adapter format/current source checks |
| M | [backend/src/integrations/services/github-app.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/github-app.service.ts) | Installation: authenticated provider user-to-installation verification and actual metadata; fail closed missing source/ownership/disabled |
| A | [backend/src/integrations/services/inbound-callback.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/inbound-callback.service.ts) | OAuth/installation: current B2 credential and persisted creation authority before exchange and write; bounded trusted scope |
| M | [backend/src/integrations/services/oauth.service.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/oauth.service.spec.ts) | OAuth: retained identities and protocol/error tests |
| M | [backend/src/integrations/services/oauth.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/oauth.service.ts) | OAuth: fixed redirects, aliases, supported provider code exchange validation/timeout/PKCE and safe callback errors |
| M | [backend/src/integrations/services/webhook-verification.service.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/webhook-verification.service.spec.ts) | Signature: provider-specific real HMAC positives and malformed/wrong-byte negatives |
| M | [backend/src/integrations/services/webhook-verification.service.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/integrations/services/webhook-verification.service.ts) | Signature: exact-byte strict format/length comparison; malformed timestamp closure |
| M | [backend/src/security/csrf/__tests__/redis-csrf-token.repository.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/src/security/csrf/__tests__/redis-csrf-token.repository.spec.ts) | State: typed house-store test double includes new method; original assertions retained |
| A | [backend/test/e2e/inbound-callback-authenticity.e2e.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/test/e2e/inbound-callback-authenticity.e2e.spec.ts) | HTTP/SEC: actual AppModule/middleware/guards, callback positives and negatives, safe unavailability/legacy |
| M | [backend/test/e2e/oauth-flow.e2e.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/test/e2e/oauth-flow.e2e.spec.ts) | Inherited D1: preserve named redirect302 and incomplete callback assertions; use actual integration-creation authority and add ordinary-reader denial |
| M | [backend/test/harness/fixtures.cjs](/Users/kutubuddin/Downloads/Zenith/backend/test/harness/fixtures.cjs) | Synthetic configuration only: reproducible callback client/signature fixtures and ephemeral generated app key |
| A | [backend/test/harness/inbound-callback.fixture.ts](/Users/kutubuddin/Downloads/Zenith/backend/test/harness/inbound-callback.fixture.ts) | Owned fixtures: A/B identities, persisted mappings, local provider recorders; real security/role unchanged |
| A | [backend/test/integration/inbound-callback-authenticity.integration.spec.ts](/Users/kutubuddin/Downloads/Zenith/backend/test/integration/inbound-callback-authenticity.integration.spec.ts) | INT/SEC/CONC: real Redis consumption, PG writes/bindings, revoked identity/current grants, races/outages |
| M | [backend/test/jest-e2e.json](/Users/kutubuddin/Downloads/Zenith/backend/test/jest-e2e.json) | Discovery: new owned E2E suite with old selections retained |
| M | [backend/test/jest-integration.json](/Users/kutubuddin/Downloads/Zenith/backend/test/jest-integration.json) | Discovery: new owned INT suite with old selections retained |
| M | [backend/test/suites.json](/Users/kutubuddin/Downloads/Zenith/backend/test/suites.json) | Discovery: additive ownership, no skip/filter/empty-pass relaxation |
| A | [docs/plans/2026-10-14-d1-inbound-callback-authenticity.md](/Users/kutubuddin/Downloads/Zenith/docs/plans/2026-10-14-d1-inbound-callback-authenticity.md) | Docs: readiness/design/manifest and bounded execution |

Final documentation closure is limited to BACKEND_REQUIREMENTS.md,
BACKEND_ARCHITECTURE.md, BACKEND_ROADMAP.md, the existing D1 design record and this
new A–Z acceptance record. These paths were already frozen. Backend source/tests,
dependencies, migrations and runtime configuration remain exactly at the reviewed executable.

## Evidence index

Evidence lives outside the checkout so logs and immutable source snapshots do not
alter accepted source content. JSON result files are paired with natural process
EXIT/PID receipts and logs; COMMANDS.jsonl records invocations. Original failed
attempts are retained and never relabeled as final passes. Final closure receipts
are produced after the documentation commit so its exact SHA can be recorded
without a self-referential commit hash.

- Authority and exact C4 integration: [OWNER_HANDOFF.txt](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/OWNER_HANDOFF.txt), [AUTHORITATIVE_INPUTS_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/AUTHORITATIVE_INPUTS_R1.json), [STARTING_GIT.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/STARTING_GIT.json), [REMOTE_AND_PROCESS_PREFLIGHT.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REMOTE_AND_PROCESS_PREFLIGHT.json), [C4_MAIN_INTEGRATION.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/C4_MAIN_INTEGRATION.json), [D1_STARTING_GIT.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/D1_STARTING_GIT.json).
- Predeclared scope and actual source: [FROZEN_SCOPE_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/FROZEN_SCOPE_R1.json), [FROZEN_SCOPE_ADDENDUM_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/FROZEN_SCOPE_ADDENDUM_R1.json), [SOURCE_AUDIT_R6.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/SOURCE_AUDIT_R6.json), [ACCEPTED_SOURCE_MANIFEST_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/ACCEPTED_SOURCE_MANIFEST_R1.json).
- Unchanged baseline and genuine defects: [C4_BASELINE_TEST_IDENTITIES.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/C4_BASELINE_TEST_IDENTITIES.json), [BASELINE_CALLBACK_PROBES_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/BASELINE_CALLBACK_PROBES_R1.json), [BASELINE_BROADER_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/BASELINE_BROADER_R1.json), [LEGACY_BILLING_BASELINE_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/LEGACY_BILLING_BASELINE_R1.json).
- Corrected executable and official author gates: [CODE_PROVENANCE_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/CODE_PROVENANCE_R2.json), [correction-r14-SOURCE.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/correction-r14-SOURCE.json), [AUTHOR_GATES_R14.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/AUTHOR_GATES_R14.json), [UNIT_R14.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/UNIT_R14.json), [INT_R14.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/INT_R14.json), [COMPOSITION_R14.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/COMPOSITION_R14.json), [BROADER_R14.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/BROADER_R14.json), [EXECUTED_SECURITY_MATRIX_R14.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/EXECUTED_SECURITY_MATRIX_R14.json), [CATALOG_PARITY_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/CATALOG_PARITY_R2.json).
- Independent failed review and bounded correction: [D1_INDEPENDENT_SECURITY_REVIEW_R1.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/D1_INDEPENDENT_SECURITY_REVIEW_R1.md), [REVIEWER_PROVENANCE_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_PROVENANCE_R1.json), [REVIEWER_PROBES_R2.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_PROBES_R2.json), [CORRECTION_PLAN_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/CORRECTION_PLAN_R1.json), [CORRECTION_BEFORE_R12.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/CORRECTION_BEFORE_R12.json), [CORRECTION_INT_R12.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/CORRECTION_INT_R12.json).
- Same-context corrected independent recheck: [D1_INDEPENDENT_SECURITY_ACCEPTANCE_R2.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/D1_INDEPENDENT_SECURITY_ACCEPTANCE_R2.md), [REVIEWER_PROVENANCE_R4.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_PROVENANCE_R4.json), [REVIEWER_PROBES_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_PROBES_R3.json), [REVIEWER_UNIT_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_UNIT_R3.json), [REVIEWER_INT_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_INT_R3.json), [REVIEWER_CATALOG_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_CATALOG_R3.json).
- Process, connection and resource closure: [REVIEWER_TEARDOWN_OBSERVATION_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_TEARDOWN_OBSERVATION_R3.json), [REVIEWER_CONNECTION_CLOSURE_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_CONNECTION_CLOSURE_R3.json), [REVIEWER_PROCESS_CLOSURE_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/REVIEWER_PROCESS_CLOSURE_R3.json), [FINAL_FIXTURE_TEARDOWN_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/FINAL_FIXTURE_TEARDOWN_R1.json).
- Final immutable provenance: [FINAL_GIT_STATE_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/FINAL_GIT_STATE_R1.json), [D1_INDEPENDENT_FINAL_RECEIPT_R3.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/D1_INDEPENDENT_FINAL_RECEIPT_R3.json), [EVIDENCE_SHA256_R1.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/EVIDENCE_SHA256_R1.json).

Official author commands on immutable correction-r14 (arguments and output paths
are retained in AUTHOR_GATES_R14.json):

| Gate | Command | Result |
|---|---|---|
| Lint | `npm run lint` | 0; six inherited warnings |
| Build | `npm run build` | 0 |
| Types | `npm run typecheck`, `npm run typecheck:all` | Both 0 |
| Discovery | `npm run test:discovery` | 0 |
| UNIT | `npm test -- --runInBand --json --outputFile=…/UNIT_R14.json` | 0; 1,024 passed |
| INT | `npm run test:integration -- --runInBand --json --outputFile=…/INT_R14.json` | 0; 288 passed |
| Composition | `npm run test:composition -- --runInBand --json --outputFile=…/COMPOSITION_R14.json` | 0; 7 passed |
| Whole E2E | `npm run test:e2e -- --runInBand --json --outputFile=…/BROADER_R14.json` | 1; 171 passed, one unchanged D2 failure |

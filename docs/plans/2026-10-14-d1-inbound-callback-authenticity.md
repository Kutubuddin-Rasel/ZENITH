# P0-D1 readiness and bounded design

Status: DONE/BLOCKED — INDEPENDENTLY ACCEPTED (2026-10-18). Owner authorizes local C4 integration, this D1 branch,
implementation, local verification and one fresh independent final review.
No D1 main integration, push, deployment, live provider call, D2/F4 implementation,
schema change or new SYSTEM/global authority is authorized.

## Accepted base and scope

Local main fast-forwarded from accepted C3
`eba415a7a5662a1d119f0192ed1ebbb53986d15f` to accepted C4 documentation HEAD
`d32a2bc9c9a456d4ed391abae327cad30afdf7e1`. No merge commit or accepted-history
rewrite. Reviewed executable remains `f486e01f2d3c8c55388f5309322d654c335e327d`,
backend `a369e69e25ebc3a0fd616f7ab73966502fc930ef`, production source
`8f873d71bb55cc9b50aeacba9f3098dda0bd4a2a`. Fresh fetch finds origin/main at C2
`d1e5af0adcc92a7681b1ba77cc4333384aa622b4`, an ancestor; no unexpected divergence.
Neutral D1 branch: `p0-d1-inbound-callback-authenticity`, from exact accepted C4.

[C4 integration receipt](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/C4_MAIN_INTEGRATION.json)
and [starting state](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/D1_STARTING_GIT.json)
retain exact commands, configured human identity, source parity and clean state.

The owner handoff governs the D1 card and D2/F4 separation. AGENTS.md,
requirements BR-002/003/006/401/410/800, architecture, roadmap, E1 and accepted
B2/B3/C1–C4 contracts apply. Standalone master-plan D1/D2/F4 cards and T/U/V are
not present in the authoritative repository materials; the explicit handoff
defines readiness, completion gates and reporting. This absence is recorded,
not replaced with invented requirements. D-17 and global D-24 remain unresolved.

[Frozen manifest](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/FROZEN_SCOPE_R1.json)
declares 38 source/test/fixture/document paths with original hashes and obligations.
Necessary additions require a pre-edit numbered addendum. No dependency, lockfile
or migration change is planned. Temporary source snapshots exclude owner .env.

## Characterization

Unchanged full UNIT rerun passes 934/934; broader E2E is 133/135, with exactly
the inherited D1 redirect and D2 credential-response failures, no skips/runtime
error suites. The first unit attempt hit sandbox socket restrictions; its failed
results remain retained and the identical source passes with local permissions.
Native probe attempts exposed an absent TypeScript alias loader and incorrect
fixture-wrapper usage. Those are harness failures and count as zero security
evidence. The corrected native probe records actual HTTP status, current runtime
role, provider attempts and tenant after-state, including already contained paths.
No missing fixture, malformed SQL or HTTP500 is classified as accepted denial.

The D1 source-only packet was rechecked against accepted C4: ordinary initiation
writes req.session although no Express session middleware populates it; its
callback is bearer protected. Installation state is unsigned Base64 and lacks
expiry/consumption. The public App webhook skips verification when signature or
secret is missing. Existing tenant/RLS guards may contain downstream persistence;
source weaknesses are not claimed as successful cross-tenant writes without proof.
The actual canonical Stripe parser is inspected and exercised, rather than
assuming the historical wrong-path description still applies.

## State design

Use opaque cryptographic state and the existing strict Redis security-store
contract, extended with atomic one-time consumption and TTL validation. Store
provider, operation, actor/tenant, the same B2 access-credential/session claims,
configured callback/return URI, expiry, browser-proof hash and applicable PKCE
verifier. Never store access/refresh tokens or use client tenant claims.

A short-lived HttpOnly SameSite=Lax cookie binds the initiating browser. Preview
checks cannot authorize completion; the atomically consumed value is checked
again. Incorrect proof/provider/redirect denies, exactly one concurrent callback
can consume, and corruption/outage/uncertain replies remain unavailable. Expiry
is capped by both ten minutes and the initiating credential's expiry. A failed
provider exchange consumes the operation; retry requires a fresh initiation.

Express session wiring would add a second store/lifecycle alongside existing
B2 identity. Self-contained signed state would still need shared replay storage.
The house Redis primitive is the smallest complete choice. It is an operation
receipt, not a new login/session identity. Callback execution revalidates the
same B2 user, password generation, JTI, session, tenant and current persisted
integration-creation authority; it creates no user or role. Reuse existing
integration creation's same-tenant administrator rule, with no project override.
The inherited redirect positive keeps its 302 assertion with a currently
authorized creator fixture; ordinary readers receive an explicit negative test.

## Provider and transport design

Keep configured authorization/token endpoints and redirect destinations; never
derive them from Host or forwarding headers. Normalize existing callback aliases.
Use S256 PKCE where the actual configured provider supports it, bounded exchange
timeouts and strict token-response validation. Error descriptions, codes, tokens
and state are excluded from logs and callback output. OAuth callbacks are narrowly
public because validated state/code exchange authenticates that operation;
unrelated mutations retain their existing guards.

GitHub's setup URL installation_id is not proof of installation ownership.
After state/browser validation, bind a second one-time user-authorization step
to the selected installation and original deadline. The App user access token
must prove that the exact configured App installation is accessible; validate
current actual provider metadata, then recheck current tenant/creator before
scoped persistence. No account-login guess, empty-provider fallback, disabled
installation reactivation or missing-state success redirect.
[GitHub setup guidance](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url)
and [user installation endpoint](https://docs.github.com/en/rest/apps/installations)
define that provider proof. [GitHub OAuth](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
defines the S256 challenge/verifier exchange.

GitHub App ingress requires the exact original Buffer, configured secret, strict
SHA256 signature, supported event/source shape and stable delivery identity before
any dispatch. A signature does not supply an approved global principal. Read-only
authenticated ping may succeed; business events without approved tenant/audience
authority remain unavailable. Protected legacy provider callbacks remain explicit
contained capabilities; no broad Public exemption or new provider support.

Stripe uses its actual SDK over original raw bytes, strict supported timestamp
and signature framing, configured endpoint secret and bounded request parsing.
Canonical path is derived from actual registration. The old route is explicitly
unavailable. Signed financial events lack approved durable D-17/F4 acceptance;
deny/unavailable before effects rather than acknowledge discarded billing work.
No billing receipt system is added. [Stripe signature guidance](https://docs.stripe.com/events/manage-webhook-endpoints#signature-errors)
requires unchanged request bytes before JSON parsing. Request-parser and callback
diagnostic prerequisites are narrowly declared in the manifest, outside broad D2.

## Verification, review and closure

Owned PG17/pgvector and Redis fixtures use dynamic loopback ports, unchanged E1/C2
migrations, separate setup/migration identities and non-owner zenith_c2_app for
all security subjects. Provider recorders replace transport only. Actual AppModule,
global guards, raw parsing, B2 validation, C3 authority and C2 RLS remain registered.
No real provider registration, code exchange, token, secret or production data.

Q/UNIT/composition/full INT/affected and broader E2E run on immutable inputs.
Retain C4's 934 UNIT,256 INT,7 composition,128 affected and135 broader identities
as multisets. D1 is owned and must turn green; D2 remains separately failed.
SEC records actual statuses/redirects, signatures/state decisions, runtime role,
database after-state and adapter counters. CONC uses actual competing one-use
requests and provider preparation-versus-revocation barriers. No exactly-once
remote delivery or distributed atomicity claim.

One fresh independent reviewer follows author gates and attempts independent
negative probes across all 32 owner categories. Original failures and commits
remain; the same context rechecks any bounded correction. No self-certification
or VERIFIED claim. Teardown follows reviewer completion: close apps/pools/Redis/
workers, remove only exact owned containers/networks, verify refused ports and
preserve unrelated resources, evidence and backups. Final A–Z and debt matrix
must qualify D2/D17/D24/F4/D19/SYSTEM/Session/D14/production and later milestones.

## Installation ownership qualification

The existing installation ID column has no global uniqueness constraint. Ordinary
C2 runtime access cannot inspect another tenant's mapping, and D1 may not add
global authority. The interactive callback therefore requires an active,
non-legacy persisted mapping in the initiating tenant and refreshes only that
mapping after provider user proof. Unknown/foreign mappings deny; callback-based
new mapping provisioning remains unavailable pending approved ownership authority.
Unused account-wide mutation methods are contained. Provider verification returns
a one-use continuation bound to the current actor/tenant; direct forged service
payloads cannot dispatch a metadata write.

## Historical first-candidate author gate receipt (2026-10-17; review was pending)

Immutable `author-r11` passes lint (six inherited warnings), build, production and
all-source type checks, discovery, UNIT 145/1024, INT 10/287 and composition 2/7.
The complete nine-suite E2E run executes 172 bodies: 171 pass; the only failure is
the unchanged D2 integration credential response. All 167 affected bodies pass,
including all 128 accepted C4 affected identities and the original two OAuth
identities. Multiset comparison preserves all 934/256/7/135 inherited identities.
The unchanged 84-table,79-RLS-table,316-policy,330-grant,16-helper catalog and two
migration ledger match accepted C4 exactly. No schema/dependency change.

The post-freeze bounded addendum covers the second registered JWT-protected
`POST /billing/webhook` path and its direct service dispatcher. Baseline actual
HTTP is 401 without JWT and 400 with JWT because parsed JSON reaches the SDK.
The legacy HTTP path now explicitly returns501 after authentication; the direct
service uses the canonical real-SDK verifier and F4 containment. Existing private
financial handlers remain unreachable through either callback; F4 is deferred.
SAML callback remains B1-contained; outbound webhook management is not inbound
provider ingress. The frozen manifest plus addendum declare every changed path.

[Author gates](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/AUTHOR_GATES_R11.json)
and [executed security matrix](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/d1/EXECUTED_SECURITY_MATRIX_R11.json)
retain the actual inputs, statuses, runtime roles, counters and ordering. Earlier
failed harness/type/lint runs remain retained; they are not accepted evidence.
Only one fresh independent context may decide security acceptance.

## Corrected executable and independent acceptance (2026-10-18)

The first candidate's gate receipt above is retained as historical evidence. The
fresh reviewer subsequently reproduced F1: a stale full-entity installation save
could reactivate a mapping after an authenticated disable committed. The rejected
executable `581754fd8560ff2af25cbd75f459a34e518cddc6`, failed review and raw probes
remain unchanged. Its direct child `29540e197feb9a087c651bf0c80e7f2f8ccd4373` corrects
only that handler and its unit/native regression tests: transactionally lock/reread
the actual mapping, check current active/account binding and save only metadata.

Final immutable correction-r14 gates: lint/build/both type checks/discovery exit0,
UNIT 145/1,024, INT 10/288, composition 2/7, all 167 affected E2E bodies passing
within the complete nine-suite run. Complete E2E is 171/172; only unchanged D2 fails.
All inherited C4 identities remain. The executed matrix has 69 native HTTP/INT cases.
The same fresh independent context returns SAFE TO ACCEPT AS P0-D1 DONE/BLOCKED;
46 independent probes pass, including both actual SQL lock orderings. It also
freshly passes full UNIT/INT/lint/all-source types and exact C4 catalog parity.
No material D1 security finding remains on the corrected executable.

Applications/connections/workers close without forceExit. The exact two owned
containers and one project network are removed; ports 56058/56059 refuse connection.
All three unrelated containers are preserved. Final documentation/source parity,
metadata and clean Git state are recorded in the same-context final receipt linked
from the [complete A–Z acceptance](2026-10-14-d1-acceptance.md).

This remains synthetic local DONE/BLOCKED, never VERIFIED. Main stays accepted C4;
no D1 main integration/push/deployment/live provider or D2/later implementation.
New App mapping provisioning, business/financial webhook effects, D2/D17/D24/F4,
SYSTEM/Session-ID/production and the other debt in the A–Z report remain qualified.

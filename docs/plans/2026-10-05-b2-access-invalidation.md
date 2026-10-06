# P0-B2 bounded access/invalidation design and Ready inventory

Base: independently accepted A3 `71a6565cb74a43e636b28cbafc88b2bb6207f50e`.
A3 final independent verdict: **SAFE — GLOBAL BOOTSTRAP READY FOR B2**.
D-25 is accepted in BACKEND_ARCHITECTURE.md. This plan records current state
separately from the selected correction; it is not verification evidence.

## Current token inventory

| Credential | Issuer / signing material | Current claims / lifetime | Actual consumers |
|---|---|---|---|
| Access JWT | TokenService.issuePair, JWT_SECRET | userId/email/name/isSuperAdmin/optional organizationId/passwordVersion/jti; iat/exp; auth.jwt.accessTokenExpiry default 15m; no purpose/session | registered Passport jwt bearer strategy; global guard incorrectly requests nonexistent jwt-cookie; board/notification validators incorrectly expect sub |
| Refresh JWT | same issuer, JWT_REFRESH_SECRET | same identity, different jti; no purpose/session; default 7d | jwt-refresh reads refresh_token HttpOnly cookie; TokenService refresh compares one User.hashedRefreshToken bcrypt hash |
| Pending 2FA JWT | TokenService.issueTwoFactorSession, JWT_SECRET | userId/email/purpose=2fa_verification/iat/exp; default 5m | POST auth/verify-2fa-login; signature-only WS guard can accept it |
| Email verification | RegistrationService; crypto.randomBytes(32), raw hex stored on User | single purpose opaque 256-bit credential, 24h DB expiry | UsersService.verifyEmail; never JWT issuer/verifier |
| 2FA recovery | RecoveryTokenService; randomInt 64-character alphabet, SHA256 stored | linked user, single-use 15m | 2FA recovery redemption; never JWT verifier |
| Invites | invite-owned opaque token | invitation status/expiry/user linkage | RegistrationService.redeemInvite delegates final issuance to LoginCoordinator |
| Provider/API credentials | integration/API-key owners | external credentials, not application access JWTs | their own adapters/guards; B3/API-key admission excluded |

Repository-wide sign/verify caller inventory found no other application JWT issuer,
no password-reset JWT issuer and no Workflows gateway. Workflow HTTP controllers
use the registered HTTP guards. SAML issuance is contained by B1's unavailable
production boundaries; it does not create a second admitted access shape.

## Registered HTTP and WebSocket paths

AuthCore submodule registers JwtStrategy as `jwt`, JwtRefreshStrategy as
`jwt-refresh`, and LocalStrategy in LocalAuthModule. Core global AuthCoreModule
registers JwtAuthGuard (`jwt-cookie`, nonexistent) then PermissionsGuard.
Auth route guards use `jwt`; @Public metadata is shared. Login returns access in
body and refresh in HttpOnly cookie; access extraction is bearer-only. Preserve
this actual SPA contract. GET refresh's global-public mismatch needs bounded
@Public so its explicit refresh + CSRF guards can run.

GatewaysModule registers BoardGateway and WsJwtGuard; the latter is currently
unmounted. Board handshake and auth:refresh duplicate JWT_SECRET verification
and expect sub/email. Join/leave do no current token recheck. Reconnect validates
stored board membership but does not check blacklist/user/session/lock. An unused
WsAuthenticator repeats those stale sub rules; adopt it as the transport helper
using the existing TOKEN_VERIFIER contract. Retain board access/anti-enumeration
and same-subject token refresh. WsSessionStore is room recovery, not security
truth. Its fail-soft behavior remains.

NotificationsGateway allows transport connection and authenticates through the
existing `authenticate` event, expecting sub and verifying only the signature.
Preserve that event UX; handshake credentials may authenticate directly, but no
user room or private delivery occurs before authentication. Validate each later
message and private outbound delivery using the same current access verifier.
No Workflows gateway exists in registered/source inventory.

## Both session models

Auth UserSession (`user_sessions`): UUID id/userId FK, exact SHA256 refresh hash,
nullable expiry and device metadata; deletion means revocation. No tenant/status/
version columns. SessionsService creates/list/revokes rows, but createSession has
no production callers and no token links today. Password change synchronously
deletes rows (optionally preserving a caller-provided currentSessionId); access
checks optional passwordVersion, while refresh never checks it. Logout clears
one bcrypt User refresh hash and optionally blacklists access; rows do not gate.
Fix uses this existing model for newly issued JWT sessionId and exact refresh
rotation. Require finite future expiry, owner binding, current user organization
and exact passwordVersion. No schema change; deleted/expired row denies both
protocols. Use compare-and-set refresh hash updates to prevent two winners.

Session-domain (`sessions`): separate UUID PK plus unique sessionId; userId FK,
active/expired/terminated/suspended status, isLocked/expiry and metadata. No
organization/version column or active token issuer linkage; nullable tokenHash
is historical consolidation target, not active refresh validation. Query reads
direct PostgreSQL, no cache admission. Its interceptor is exported but not
mounted. Do not conflate/delete models or mount it as universal mandatory
admission. Global HTTP guard checks optional session-domain x-session-id/cookie/
query linkage against the authenticated subject, active/unlocked/future-expiry
and loaded current user's organization/passwordVersion. Refresh must not revive
expired state or fabricate a current timestamp on missing session. Repair the
interceptor's ownership rule for any future/direct consumer; no universal mount.

## Current Redis outcomes and selected semantics

| Outcome | Current helper/security effect | Selected bounded behavior |
|---|---|---|
| legitimate absent | get=null, counter=0 | null means only successful Redis absence |
| disconnected/not ready | generic get=null/counter=0/set=false | security provider throws sanitized unavailable; never admit |
| command throw/timeout | generic get collapses null; breaker fallback null | security calls bypass fail-soft cache/breaker, propagate sanitized unavailable |
| set succeeds | blacklist true | require OK then report true |
| set false/failure | blacklist ignores result and reports true | throw unavailable, no successful logout/revoke response |
| delete absent | generic false confuses absent/failure | successful DEL 0 is valid idempotent clear; I/O error throws |
| lock counter increment | INCR+EXPIRE split; partial write/counter=0 on failure | atomic Lua INCR+first TTL, errors throw |
| reconnect | same client no durable-local truth | every admission rereads authority; persisted revocations remain |
| stale allow | WS retains identity indefinitely | each protected message and outbound private delivery revalidates |

General cache APIs, permission cache, circuit breakers, room-recovery caches,
CSRF/rate-limit behavior and performance remain outside B2. Security store reuses
the existing CacheModule client/config: offline queue disabled, finite configured
command timeout; no extra client, no local allow cache. Statistics return real
repository data or explicit unavailable; blacklist's fake sentinel is removed.

## Minimal implementation and boundaries

Move existing token/lock providers to a non-global leaf AuthTokensModule, imported
by AuthCore, Gateways and Notifications. This avoids importing the entire Auth
aggregator into feature modules/cycles. Reuse existing public TOKEN_* interfaces;
no second strategy or authentication framework. Passport jwt and every WS path
share TokenService current-claims validation. HS256 keys remain separate with
explicit access/refresh purpose, required current sessionId/passwordVersion/jti/
iat/exp. Fresh DB context is returned, rejecting changed organization/version.
Initial 2FA login issues only pending credentials, with no durable final session
or refresh hash before verification. Password change retains its existing
version bump + row deletion policy; old credentials reject even if a row was
preserved. Logout reports success only after denylist and session invalidation.

Security Redis has a dedicated narrow technology-hiding contract because the
existing cache contract cannot distinguish absence from failure. No migration
is required. CAS rotation requires explicit competing-refresh testing (CONC).
Application dependencies are unavailable rather than admitted on failure.

## Frozen manifest and verification

Exact pre-edit file hashes and planned paths are append-only in
`zenith-continuation/b2/READY_MANIFEST.json`. Unused planned files may remain
unchanged; unexpected unrelated scope requires stop. Direct callers include
board IssueBroadcastAdapter/raw emits, Notifications private delivery, Auth
session management and password current-session selection; those are inside
manifest. No B3/C1/C2/SAML enablement/general cache redesign.

Add meaningful failing-before/passing-after credential and security-write tests.
Use actual login issuance and global guards, real Socket.IO namespace protocol,
official E1-migrated disposable PG17/Redis, no synchronize/provider bypass.
Preserve all accepted test identities; update stale credential fixtures to the
D-25 current shape with real validator I/O fixtures, never guard bypasses.
Q/UNIT/DISC and exact INT/E2E/SEC/CONC outcomes pinned to source hashes and final
SHAs. Preserve failures; teardown owned app/resources/processes/containers.
Fresh independent B2 security review required; do not self-certify VERIFIED.

Runtime parity addition: inspection of RedisIoAdapter found `skipMiddlewares:true`
on recovery. B2 sets it false and its WS fixture uses this exact production adapter
before initialization. Both paths are frozen in READY_MANIFEST_ADDITION_2 before
edits. General adapter configuration, TLS/CORS/admission policy are unchanged.

## Local execution handoff

Implementation follows the shared-validator/security-store/session design above.
The production Redis adapter's close path now also closes its actual Socket.IO
server, exposed by production-adapter fixture parity; no forceExit workaround.
Final source-only snapshot `profile-correction-r17` has passing build, both type checks,
lint (0 errors, inherited 5 warnings), 130 UNIT suites/855 bodies and discovery.
INT executes 13/13; whole-app executes 38 bodies with 36 passed, all 31 B2 cases
passing and two unchanged D1/D2 assertions failing. See roadmap for owners and
append-only evidence for exact commands/hashes and failures. All 799 accepted A3
UNIT identities are retained, with 56 added. Fresh final independent review accepts
exact `bb24f5b271ee2dcf95770c133720e0cd6ebea6d4` as **SAFE TO ACCEPT AS P0-B2
DONE/BLOCKED**. Its 85 focused/wiring bodies, 11 synthetic-I/O race checks,
all-source types and independently recomputed provenance pass. Dependency-backed
whole-app evidence is inspected author evidence, not a reviewer rerun. Broader
CI/product debt prevents VERIFIED.

The password-change test isolates only the external HIBP HTTP response because
the inherited general-cache breaker failed to store/read a synthetic cached
result. Earlier attempts reached a public synthetic-prefix lookup; final fixture
executes the real breach parser, password policy/CSRF/Argon2 and DB invalidation
with no live provider request. No production cache or breach policy change.

Correction after first independent review: reject generation upgrades between
password authentication/refresh validation and issuance. Pending 2FA carries its
verified password generation into final issuance. Reject present Redis JSON null
as corrupt rather than a cache miss. Failing-before/passing-after regressions
and a real Redis present-null case preserve the exact review findings; the first
review was interrupted without a verdict. The corrected-candidate FIX REQUIRED
review and final acceptance are recorded separately below. No added file or new
scope beyond the frozen B2 paths.

Final concurrency prerequisite correction: c29 independent review returned FIX
REQUIRED for logout snapshot writes and repeated password generations; its
read-only follow-up also reproduced ordinary profile snapshot rollback. Pre-edit
Ready additions 3/4 freeze the six required existing files. The existing
UserRepository now exposes expected-generation password rotation backed by one
conditional UPDATE. Stale rotations explicitly conflict; user-domain/lifecycle
writes use existing partial updates for intended columns, retaining current
behavior and new-user creation. All three races fail first against their unsafe
source snapshots and pass through actual whole-app PostgreSQL; four functional
characterizations protect verification, activation and profile behavior. Scope is
58 paths including the original design/docs. The fresh final security review
accepts only bb24f5b, after inspecting every changed path and current caller;
neither earlier review is acceptance of this correction. Its report is
`/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/b2/B2_FINAL_INDEPENDENT_REVIEW.md`.
All owned fixtures are removed, and the final 154-group audit confirms no owned
test/review process remains. Docker stays running. A documentation-only completion
commit must retain the accepted backend subtree exactly. No B3/C1 work, push or
deployment; D-26 and C1's non-owner/tenant/bypass/D-19 preparation remain unsettled.

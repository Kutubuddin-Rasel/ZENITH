# P0-B3 admission controls — bounded design and Ready inventory

Base: independently accepted B2 documentation-complete
`a010637f5ff1decda5514b868a12c3350638cf20`; backend
`d61ac301f1f58ad012ceeac632a6bdd2cfc32983`. Branch:
`codex/p0-b3-admission-controls`. Owner handoff authorizes implementation and fresh
independent security review. D-26 is accepted; D-24 approves only dynamic synthetic
loopback topology. Global deployment/CI/provider qualification remains unresolved.

## Current routes and boundaries

The source AST inventory records 494 declared HTTP routes in
`zenith-continuation/b3/READY_ROUTE_INVENTORY.json`: 21 public declarations, one
local API-key consumer, and 248 routes mentioning CSRF metadata/guards. These are
source declarations, not an assertion that all 494 controllers are registered;
actual AppModule preview composition records 492 registered controller routes in READY_REGISTERED_ROUTES.json; executed whole-app selections prove the relevant live paths.

| Route/category | Method | Current auth mode | Cookie involvement | CSRF | API key | JWT | Rate/abuse control | Scope source | Shared state |
|---|---|---|---|---|---|---|---|---|---|
| Public health/metrics/marketplace/callback declarations | GET/POST | Public plus explicit route trust | Callback-specific legacy behavior | No blanket browser exemption added | None | Public metadata | Global route/IP budget | Feature trust contract | Redis, feature dependencies |
| Ordinary protected resources | GET/mutations | Current bearer JWT + declared permission/resource guards | No access-cookie authentication exists | RequireCsrf stateful guard bypasses bearer authority | Not supported | Mandatory | Global route/IP plus existing Throttle overrides | Current DB user/resource policy | Redis/PG |
| auth/login/register/2FA/recovery | POST | Public credential/OTP contracts | Login sets refresh/CSRF cookies | Existing guards | Not supported | Final/pending issuance remains B2 | Existing 5/3 and recovery windows + account lock | Authenticated password/OTP context | Redis/PG |
| auth/refresh | GET (state-changing exception) | Explicit jwt-refresh cookie strategy | Ambient HttpOnly refresh cookie is authority | Local stateless double-submit, currently no origin check | Not supported | Refresh only, no access JWT requirement | Global route/IP + CSRF penalty | Current B2 identity/Auth row | Redis/PG |
| Password/2FA/session/account security mutations | POST/DELETE | Current bearer + existing route guards | Bearer is authority; cookies do not authenticate | Existing RequireCsrf/stateful contract | Not supported | Mandatory | Existing route overrides, global/IP and lock | Current authenticated principal | Redis/PG |
| api-keys create/list/read/update/revoke/rotate | CRUD | User bearer only | No key-management cookie auth | Existing bearer contract | Cannot self-authenticate management | Mandatory | Global route/IP | Current user and persisted key owner | PG, Redis rate |
| telemetry/beat | POST | ApiKeyGuard plus conflicting global JWT | Key is non-ambient authority | No CSRF requirement currently | Only deliberate key consumer | Incorrectly also required | Global 60/min/IP + per-key minute counter | Joined key owner organization; no required scope yet | PG/Redis/BullMQ |
| telemetry/analytics | GET | User bearer | None | Safe bearer read | Not supported | Mandatory | Global route/IP | Current user organization | PG/ClickHouse |
| access-control rules/test/emergency | CRUD/POST | Bearer + existing RequirePermission | No cookie auth | Existing bearer contract | Not supported | Mandatory | Global route/IP | Existing permission and organization scope | PG, current cache can retain stale allow |
| Integration creation/configuration | CRUD | Existing JWT/admin guards | OAuth session defect is D1 | Existing declared contract | Not supported | Mandatory | Global route/IP | Existing integration authorization | Redis/PG/provider adapters |

API keys use CSPRNG `zth_live_` plus 24 random bytes, a 12-character lookup prefix
and bcrypt cost 10; raw secrets are returned only by create/rotate and never
persisted. Repository queries select active prefix candidates with joined user and
project; validator checks hash, expiry and rotation grace. Guard checks configured
IP allowlist and hierarchical scopes. The only route consumer, telemetry/beat,
declares no required scope and cannot currently authenticate with a key alone.
Key management remains user-authenticated and owner-bound. Existing rotation
transaction, summary redaction, hashing, expiry and scope vocabulary are retained.

Global stateful CSRF applies only to RequireCsrf metadata and skips bearer requests.
There is no registered access-cookie strategy to add. Refresh uses a separate
stateless double-submit guard; that guard and the stateful penalty/token storage
use fail-soft cache helpers. CORS config alone does not enforce request origins.
Cookie/header comparison remains timing-safe. Raw forwarding headers currently
affect CSRF penalties and API-key actor diagnostics without trusted-hop validation.
Express currently has no explicit trust-proxy setup; API-key IP resolution already
has a configured trusted-hop resolver.

Global Nest Throttler uses the installed Redis Lua adapter and existing route/IP
keys/limits; it opens another client with default queue/timeouts. API-key and CSRF
penalties use generic cache counters that can return zero/fail-open. No controller
uses the optional Configurable/MetricThrottler guards, so they are not copied or
rewritten. AccessControlGuard is exported but not mounted on ordinary routes;
AccessChecker is exercised by the protected admin test capability. Emergency rule
creation is permission-protected; current caches/checks can retain expired/stale
allow decisions and catch errors into default allow.

## Selected minimum design

Use narrow API-key-route metadata on telemetry with its actual local ApiKeyGuard;
the global JWT guard delegates only that deliberate mode. Require existing
`issues:write` scope because heartbeat performs issue/time activity, enforce the
key's owner and optional project binding, validate the target issue/project organization through the existing key repository's narrow PostgreSQL read, and derive organization from current
persisted ownership. Reject malformed/expired/disabled/incompatible key state;
dependency failure is sanitized unavailable. Do not add key support to other routes.

Reuse B2 ISecurityStore for API-key counters, CSRF token persistence and CSRF
penalties. Preserve existing minute/window keys and limits; use atomic first TTL
and truthful writes. Wrap the installed atomic Throttler adapter around the
existing bounded Redis configuration on the installed adapter-owned client, returning unavailable on failures/corrupt results. Cache client internals remain private. The global limiter now honors the configured Redis DB/key prefix; its route/IP hashing and windows stay unchanged. This prefix alignment can reset the old global budget for one window during a future qualified rollout.
No general-cache rewrite or process-local rate fallback.

Configure Express trust proxy only from the explicit TRUSTED_PROXIES address list;
default remains direct/untrusted. Native resolved req.ip feeds CSRF/actor extraction
and global rates, matching the existing API-key resolver. No unconditional trust,
production hop count or arbitrary forwarding header source.

Keep the global stateful CSRF owner and current bearer-only authentication.
Refresh and existing explicitly stateless cookie-sensitive contracts retain
double-submit and add allowed-origin/referer validation against existing configured
frontend/CORS origins. Bearer/API-key routes gain no cookie authentication or broad
CSRF exemption. Mixed bearer header cannot bypass actual refresh-cookie validation.

Read current access/emergency rules from the existing authoritative PostgreSQL
adapter for security decisions, rather than retain process-local allow snapshots.
Keep existing rule/permission/transaction ownership; enforce current finite expiry,
approval and organization boundaries and return unavailable on uncertain state.
Validate existing emergency reason/future expiry and expose actual configuration
in its diagnostic. This is bounded admission repair, not D-19/C1/C3 architecture.

Alternatives considered: repairing the generic circuit/cache would consume broader
cache scope; adding a second auth/rate framework would duplicate existing contracts.
The selected design reuses actual guards, scope vocabulary, native proxy handling,
installed Lua and B2 security infrastructure.

## Verification and ownership

Freeze exact paths/hashes in READY_MANIFEST.json before production edits. Add
failure-first current-entrypoint tests, preserving all 855 accepted cases and the B2 matrix. Three inherited fail-open/fake-zero case titles and assertions are explicitly corrected under D-26 and mapped to their original identities in the evidence; none are deleted. Official harness owns new admission E2E and shared-state INT;
an explicit validated affected selection must execute every declared selected suite.

Actual application tests use official E1-migrated PG17/pgvector and Redis with
synchronize false and synthetic dynamic loopback origins/ports. TWO launches two
separate child API processes with identical security configuration/shared PG/Redis.
Direct IPv6 loopback is untrusted; only the declared IPv4 loopback trusted hop may
provide forwarded identity. Cross-instance per-key rates, distinct buckets and
three synchronized competing-request repetitions inspect actual Redis values/TTL.
Outages use actual client disconnect, Redis ACL command denial and bounded pause/
timeout, followed by authoritative recovery. No test guard/provider bypass.

Q, UNIT, DISC, affected INT/E2E/SEC/TWO/CONC must pass. Broader E2E preserves D1
missing session and D2 encrypted token redaction failures separately. No provider
calls, real data, C1/C2/D1/D2 implementation, deployment or push. Teardown every
owned process/client/pool/container naturally, preserving failures. Fresh independent
read-only security review of the exact final candidate is required. Never VERIFIED
from local fixture evidence; report C1/D1/D2 dependency state only afterward.

## Independent-review fixture correction

The first fresh review of 78f4d96 returned FIX REQUIRED BEFORE ACCEPTANCE: the
native API child listened on IPv6 wildcard ::, exceeding the owner-approved
loopback-only D-24 boundary. Request destinations alone did not contain listeners.
The original review and native evidence remain preserved, without acceptance.

Each of the same two API processes now serves the exact configured Nest/Express
application through explicit ::1 and 127.0.0.1 sockets. Actual bound addresses,
ports and both socket closures are asserted and recorded. There is one AppModule
per API PID, no extra provider/guard instance or test auth bypass. IPv6 remains
untrusted; only configured IPv4 loopback is trusted. Full native integration
3/22 and Q gates were rerun on fresh R3 dependencies. All production, UNIT/E2E and
composition source is byte-identical; prior passing/known-failing results remain
qualified unchanged-source evidence. The fresh reviewer independently accepted the bounded correction and all 1241
source hashes in B3_FINAL_INDEPENDENT_REVIEW.md. All owned R1/R2/R3 resources
are removed; 69 recorded process identities are absent. B3 is DONE/BLOCKED,
not VERIFIED, with global D-24 and unchanged later-owner D1/D2 failures.

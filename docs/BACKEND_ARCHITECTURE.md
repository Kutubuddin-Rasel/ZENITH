# ZENITH Backend Architecture

This document is the architectural constitution for the ZENITH backend.

It distinguishes **current reality** from **target architecture** so ongoing refactoring remains safe and evidence-driven.

---

## 1. Architectural direction

### Decision

ZENITH will remain a **modular monolith** during the current backend completion effort.

The architecture should be designed so selected domains can be extracted later if production evidence justifies independent services.

### Why

The backend is large, but codebase size is not a sufficient reason for microservices.

The project currently benefits strongly from:
- one transactional PostgreSQL boundary for connected project-management workflows;
- simple local calls between strongly related domains;
- one deployment/debugging model;
- low organizational overhead for a small engineering team;
- existing options for independent queue-worker and infrastructure scaling.

Premature service decomposition would introduce:
- network failure between formerly local calls;
- distributed transaction problems;
- eventual consistency;
- contract/version compatibility;
- duplicated data/read models;
- tracing complexity;
- deployment complexity;
- per-service secrets/configuration;
- more difficult integration testing.

The current bottleneck is architectural consistency and completion, not evidence of monolith saturation.

---

## 2. Current technology shape

The current backend uses, among other components:

- NestJS 11;
- TypeORM;
- PostgreSQL;
- Redis;
- BullMQ;
- ClickHouse;
- Socket.IO;
- CASL;
- S3-compatible storage;
- OpenTelemetry;
- provider integrations;
- AI/RAG components.

The root application imports a broad set of independent feature modules covering identity, project management, collaboration, analytics, integrations, AI, resource management, and real-time behavior.

This is a **modular monolith in migration**, not a simple CRUD monolith.

---

## 3. Target runtime topology

The target near-term topology is:

```text
                         Load Balancer
                               |
                +--------------+--------------+
                |              |              |
              API-1          API-2          API-N
                |              |              |
                +--------------+--------------+
                               |
            +------------------+-------------------+
            |                  |                   |
        PostgreSQL           Redis             ClickHouse
            |                  |
            |                BullMQ
            |                  |
            |          +-------+--------+
            |          |       |        |
            |       worker   worker   worker
            |
        S3 / MinIO
```

API processes and workers may scale independently while remaining part of the same codebase and architectural system.

A separate process is not automatically a microservice.

---

## 4. Internal architecture model

There is no requirement that every module contain every layer.

### Simple module

```text
Controller
    |
Application Service
    |
Repository/External Port
    |
Infrastructure Adapter
```

### Complex domain

```text
Controllers / Queue / Events
            |
      Application Layer
       /            \
  Commands          Queries
       \            /
     Policies / Ports
            |
       Infrastructure
```

Use complexity only where the domain requires it.

---

## 5. Layer responsibilities

### 5.1 Transport layer

Includes:
- controllers;
- WebSocket gateways;
- queue/event handlers when acting as entry points.

Responsibilities:
- input extraction;
- DTO/schema validation;
- identity/context extraction;
- invoking application capabilities;
- mapping output.

Must not own core business policy.

### 5.2 Application layer

Coordinates use cases.

Responsibilities:
- authorization orchestration;
- business workflow;
- transaction boundary intent;
- aggregate coordination;
- domain-policy invocation;
- event/queue scheduling decisions.

Must not contain persistence-specific queries.

### 5.3 Domain/policy layer

Where useful, contains:
- state-transition policy;
- specifications;
- calculators;
- invariant enforcement;
- pure decision logic.

Not every module needs explicit domain classes.

### 5.4 Infrastructure layer

Contains implementation-specific concerns:
- TypeORM;
- QueryBuilder/raw SQL;
- Redis;
- S3;
- ClickHouse;
- external provider SDKs;
- HTTP provider adapters;
- queue adapters;
- persistence locks.

---

## 6. Dependency rule

High-level business policy must not depend on low-level implementation details.

Preferred:

```text
ProjectCommandService
        |
TemplateApplicationPort
        |
TemplateApplicationAdapter
```

Avoid:

```text
ProjectCommandService
        |
ConcreteTemplateService
```

Preferred:

```text
SearchService
        |
GlobalSearchReadPort
        |
PostgresSearchReadModel
```

Avoid:

```text
SearchService
  |       |       |
IssueRepo ProjectRepo UserRepo
```

when the real need is one cross-aggregate read model.

---

## 7. Module ownership

Every feature module should have a clear owner boundary.

A module owns:
- its internal business logic;
- its stable public contracts;
- its persistence semantics where practical;
- its events/ports;
- its tests.

Other modules should not reach into its internals.

---

## 8. Public module surfaces

Mature modules should expose a deliberately small public surface through:
- `index.ts` barrel;
- tokens;
- interfaces/contracts;
- stable view/result types;
- outbound ports where necessary;
- module class for NestJS wiring.

Concrete services, repositories, controllers, mappers, and adapters should normally remain private.

Important boundaries should be enforced with ESLint/import rules.

---

## 9. Persistence architecture

### Target rule

Application services do not directly use:
- `@InjectRepository`;
- `Repository<T>`;
- `DataSource`;
- QueryBuilder;
- raw SQL.

Those belong in infrastructure.

### Current state

The migration is incomplete.

Mature domains already use abstract repositories/ports and adapters.

Other domains still directly inject TypeORM. These are roadmap debt and must not be copied into newly refactored modules.

### Repository scope

Use repositories for aggregate-focused persistence behavior.

Do not create one generic repository abstraction that leaks ORM semantics everywhere.

### Read models

Complex cross-aggregate queries may use purpose-built read-model ports.

Search, reports, dashboards, and analytics are especially appropriate for this pattern.

---

## 10. Tenant isolation architecture

Tenant isolation is a persistence/security invariant.

Preferred:

```text
Application
    |
Tenant-aware repository/read model contract
    |
Adapter enforces tenant scope
```

Avoid relying on:

```text
Controller adds tenantId sometimes
```

Tenant context may be available globally, but repositories/read models must still make scope explicit enough to review and test.

---

### P0-C2 local implementation contract

Database defense in depth uses a runtime-only PostgreSQL DataSource/QueryRunner with trusted transaction-local CLS identity on the same physical connection. Every ordinary ORM/raw statement receives the boundary; migration CLI connections retain the separate schema owner. Runtime credentials are mandatory and cannot fall back to owner credentials. Startup refuses unsafe privileges or absent/incomplete RLS.

All 79 tenant-owned/mixed physical tables have SELECT/INSERT/UPDATE/DELETE policies; INSERT and UPDATE validate proposed parents, while reads/current-row mutations follow persisted owners. Shared catalogs and pre-tenant admission are explicitly limited. Nine documented NO FORCE tables support narrow owner functions; the non-owner/NOBYPASSRLS runtime remains subject to all policies. C1 ownership, authorization, locks, audit-before-release and atomic required receipts remain in force. No SYSTEM authority is restored.

The approved claim covers ordinary trusted operations with missing/replaced tenant predicates. Arbitrary SQL or stolen shared runtime credentials can self-assert a different GUC; database tenant identity is not cryptographic. Production roles, TLS, managed pooler mode, failover, credentials and rollout remain unqualified. Exact lifecycle and grants live in [DATABASE_LIFECYCLE.md](DATABASE_LIFECYCLE.md).

## 11. Authorization architecture

Authorization may use:
- CASL abilities;
- project/organization membership queries;
- explicit policies/specifications;
- guards for coarse transport admission.

Guards should not perform complex business mutation.

Fine-grained business authorization belongs close to the use case.

A controller must not interpret “authenticated” as “allowed.”

### P0-D3 local content/private delivery contract (2026-10-20)

Current D3 uses safe containment under unresolved D-15. The attachments module
binds an unavailable production content policy with no environment enablement.
Avatar and both release-write paths reject before staging/provider mutation.
Direct attachment commands independently authorize the real target before
processing, capture scalar context/file metadata before awaits and use projectId
for project associations. Current authority is reread around metadata/history
association. The test harness alone injects a documented synthetic ASCII validator;
this is no production-format or scanner approval.

The existing detector supplies signature evidence to a full policy validator;
validation, the existing scanner and storage receive one bounded byte snapshot.
The scanner owns a bounded INSTREAM socket and 30-second deadline; only explicit
well-formed CLEAN progresses. Disabled, malformed, infected, unsupported, failed,
timed-out and cancelled attempts reject permanently. Multipart intake limits file,
count, fields, parts and headers before complete buffering; the registered CSV
source is never stored or served. The unregistered duplicate stays unregistered.

Local storage uses strict server-generated keys, exclusive private writes and
verified no-follow regular-file descriptor reads. Bytes remain private before
metadata/history commit; failure attempts scoped compensation. Deletion commits
metadata first, then reclaims bytes, with a separate fixed/hashed recovery failure
when reclamation fails. No global sweeper, scan-state schema or historical private
file migration is added. Exact E1/C2 catalogs/migrations are unchanged; the scalar
history project ownership helper now matches the existing varchar/UUID schema and
SQL policy without altering either.

Local download captures bounded bytes, validates/scans that snapshot, rechecks
current target authority/object identity and only then emits safe attachment
headers/private no-store bytes. Cancellation disposes owned resources; pathname
replacement cannot alter the accepted stream. Public DTOs plus D2 model/transport
projection omit physical paths, keys, capability URLs and raw relations. Private /uploads suffixes are redacted in shared request/error diagnostics. Anonymous
/uploads stays disabled; unsupported remote downloads remain unavailable. Separate
contained report storage/signing and existing worker authority stay unchanged.

Real owned PG17/Redis/filesystem/scanner protocol and private S3-compatible SDK
fixtures support bounded local evidence. They do not qualify production malware
efficacy, Cloudinary, complete S3 signatures/conditional writes, bucket/CDN or signed
capability controls. D-15 and production topology/provider/operating decisions remain
open. [Design](plans/2026-10-20-d3-safe-content.md) and
[A–Z acceptance](plans/2026-10-20-d3-acceptance.md) record source-bound gates,
independent review and teardown without a VERIFIED or production-ready claim.

### P0-D2 local secret/failure contract (2026-10-19)

Current D2 keeps feature-owned public metadata views beside private scoped models.
Integration CRUD explicitly maps allowlisted nested configuration and omits
`authConfig`, deprecated ciphertext columns, private URLs, opaque provider objects
and relations. Historical health/log errors become fixed diagnostics. Updates merge
supplied fields so an ordinary public-view UI save preserves hidden credentials and
operational configuration. Refresh credentials and metadata-only health writes are
separate; D1 installation updates remain metadata-only.

Model allowlists protect JSON/class-transformer serialization in addition to owning
transport mapping. An enumerable symbol retains the owning public view across
entity spreads into the registered global response interceptor, including arrays
and nested pagination. Internal credential properties/persisted columns remain
available to authorized consumers. Arbitrary manually assembled plain objects
outside that pipeline still require explicit owning projection; this is not a
universal business-text classifier. Deliberate auth/enrollment/one-time issuance
contracts retain their existing scope.

Common credentials preserve their unversioned base64 AES-256-GCM IV/tag/ciphertext
format; the separate master module preserves hex/AAD, current/retired and supported
unversioned reads. Complete keys/versions/retired configuration validate strictly;
unknown versions or failed decrypts reject without plaintext/ciphertext substitution.
Missing non-production master material makes dependent operations unavailable;
production refuses startup. Common credential key configuration remains required.
No ephemeral key, dependency or physical migration is introduced. Unsupported
plaintext legacy provider material fails pending authorized replacement. SAML
login/provisioning/configuration/metadata remains unavailable and private storage
untouched under D-02; private model fields do not serialize publicly.

HTTP/Pino/CLS, audit, provider retry, CSRF, database and integration diagnostic
boundaries use fixed messages/codes and bounded metadata. Safe statuses and approved
unavailable codes survive; raw provider/SQL exceptions, bodies, causes and credential
URLs do not. Exported traces project names/status/events/links/resource/attributes;
metrics use registered route templates. Permitted account-email queue links are
encrypted; the authorized consumer decrypts a local copy and throws a fixed error
before BullMQ persists failures. Retry behavior and contained SYSTEM/private
processing stay unchanged.

Synthetic old/new ciphertext dump/restore and ordinary non-owner reads preserve
exact accepted E1/C2 catalogs. The only ORM ownership prerequisite is WebhookLog's
existing webhook parent edge; no RLS/schema/grant change is made. The inherited
public invitation lookup still lacks a C2 pre-tenant admission capability; an
unrelated 404 is not release/denial evidence. Production key/data/topology operations,
D-02/D-24, D-17/F4, D-14, D-19 operations, SYSTEM/global jobs, broader Session-ID
compatibility, remote CI and later milestones remain unqualified.
[Design](plans/2026-10-18-d2-secret-protection.md) and
[A–Z acceptance](plans/2026-10-18-d2-acceptance.md) distinguish current bounded
implementation from remaining target state; no VERIFIED claim is made.

### P0-D1 local inbound authenticity contract (2026-10-18)

Current D1 ingress uses the existing strict security-store contract with finite-TTL
atomic Lua consumption. An operation receipt binds opaque state, browser proof,
provider/operation, current B2 claims, configured callback/return destinations,
original deadline and supported PKCE. It is not another login/session system.
Current B2 JTI/password/session/active-user/organization and persisted integration
creator authority are reread. The bounded callback entry service alone creates a
fresh CLS actor/tenant scope from the consumed server receipt and closes/revokes
it on completion or cancellation. It grants no bypass or SYSTEM identity.

Ordinary integration OAuth supports the existing five providers. S256 applies to
GitHub/Microsoft; Jira uses its documented JSON exchange. No universal PKCE claim.
GitHub App setup advances a second one-use App user-authorization receipt without
extending expiry. The actual user-token installation, repository and profile
responses prove the configured App target. A one-use verified metadata continuation
binds actor/tenant and retained provider data. One tenant transaction locks and
rereads the existing active, non-legacy own mapping, then saves metadata only.
A stale full entity cannot overwrite activation, credentials or unrelated fields
after committed changes. Unknown, foreign or disabled mappings deny. New App mapping
provisioning remains unavailable because global uniqueness/ownership authority is
not approved. No guessed account, empty provider response or unsigned state can link.

Narrow public callback routes authenticate the external protocol; unrelated
mutations retain existing admission. Approved redirects never use Host/forwarded
headers. Exact raw parsing precedes JSON at canonical Stripe and GitHub paths;
1MiB limits and no inflation preserve signature bytes. GitHub strict SHA256 HMAC
requires its secret; read-only authenticated ping records a digest duplicate and
returns processed:false. Account-wide business events return HTTP 501 before dispatch. GitHub
HMAC supplies no authenticated timestamp; no extra freshness guarantee is claimed.
Stripe's real SDK verifies original bytes and supported timestamp framing/tolerance,
then returns HTTP 501 before billing effects while D-17/F4 authority/receipts remain unresolved.
The JWT-protected legacy billing path returns HTTP 501; its direct service delegates the same
verifier/containment. Existing uncalled financial handlers remain F4 debt.

State-store uncertainty returns HTTP 503; invalid, expired or replayed state401;
revoked creator401/403; provider rejection400; transport failure503. None become success.
Failed exchange burns state and requires new initiation. Callback query/private
error diagnostics are redacted through the shared helper/filter; credential
and refresh handling follows the bounded D2 contract above. Tested concurrent ordering does not promise global
atomicity, retroactive rollback of admitted effects or exactly-once remote delivery.
One proof cookie supports the latest browser initiation; superseded flows retry.

The modular monolith, accepted C2 RLS/E1 migrations, B2/B3 and C3/C4 boundaries remain.
[Exact D1 acceptance and residual debt](plans/2026-10-14-d1-acceptance.md) records the
synthetic local qualification; production/SYSTEM/Session-ID/D17/D24/F4 remain open.


### P0-C4 local release contract (2026-10-14)

Current bounded C4 implementation reuses TargetAuthorizationService and the
non-owner C2 connection. Prepared or cached data is released only after current
persisted requester/recipient authority over its actual source. Cached roles,
tenant match, enqueue receipts and old membership never substitute for that
decision. This section supersedes the dated C3 general-cache/visibility debt below;
the historical C3 text remains a record of its acceptance date.

Board/project caches hold canonical scoped projections, with fresh authority at
release. Board keys bind organization/project/board; slim cached child identities,
shape and active issue ownership are validated. URL-only board controller caching
is removed. The installed CommonJS opossum constructor runs correctly and uses
the current invocation's action/fallback. A general cache miss/corruption/outage
may recompute with available authoritative access; C3's stricter security cache
and B3 admission failure contracts remain unchanged. TTL is not revocation.
Redis/cache infrastructure writers remain trusted; no malicious-writer integrity
guarantee is established.

Current allowed-project sets enter the existing PostgreSQL search query before
rows/counts/pagination. Output targets and scope are rechecked; unrestricted
result caching is removed. Reports use scoped live aggregates and repeat every
required reader/export permission after preparation. Internal sourceSprintIds
and sourceIssueIds preserve the actual prepared sprint/epic identities through
formatting preparation and final typed ownership/active-state checks; they are
not response fields and are never replaced by a newly selected source. Private
streams complete current source authorization before protected bytes. Local
attachment streams issue no discarded signed capability, and the anonymous
uploads mount is removed. Previously issued external URLs are not revoked.

Document/segment targets walk persisted segment→document→project parents.
Unapproved private retrieval, ingestion, generation and concrete AI adapters
remain explicitly unavailable under D-14, including direct and configured-provider
entry points. No consent schema, provider allowlist or external data policy is
invented. Personnel/team/global resource readers without an approved policy are
contained; actual granted project forecast/ROI remains available.

Notifications reuse current active recipient, actual project/resource grants and
required watcher subscription at staging, prepared output and actual socket/port
release. Socket room labels do not grant authority; intended user and B2 credentials
are checked again after awaited selection. Inbox rows/cursors hide currently
forbidden metadata. Unbound deletion pushes are unavailable; database cleanup
continues. Private background/email/webhook/snooze/digest work without an approved
individual principal/audience skips or denies without SYSTEM scope. Existing
unconsumed watcher event channels are not an end-to-end delivery product.

Executed barriers cover preparation/population/persistence/socket selection and
real delayed BullMQ replay versus committed revocation. They establish the tested
application ordering, not distributed atomicity, exactly-once provider delivery
or withdrawal of already emitted bytes. D-19 Session audit invariants remain
unchanged. The shared-credential arbitrary-SQL C2 tenant-setting limit, unresolved
product policies, default role provisioning, duplicate module registrations and
direct search ORM dependencies remain explicit debt. Production qualification
is incomplete. [Exact C4 acceptance and limits](plans/2026-10-11-c4-acceptance.md)

### P0-C3 local authorization contract (2026-10-10)

The registered global JWT guard supplies the current trusted identity; the global PermissionsGuard binds each protected controller/handler to an explicit action and typed parameter contract. A new protected declaration without a matching contract denies. Generic `id` has meaning only in its registered route contract. `projects:edit` normalizes to the existing persisted `projects:update` action.

TargetAuthorizationService combines current active persisted actor, trusted CLS tenant, typed persisted parents, current actual project membership and current role hierarchy/grants. The fixed PostgreSQL reader uses the existing non-owner C2 connection and RLS. All supplied project/child/bulk/action targets must resolve to one actual project. Templates use actual same-organization owner/public state. Missing, malformed, deleted, foreign or conflicting targets deny; lookup failure is unavailable. Caller actorRole, userId mismatches, token super-admin flags and null/deleted role IDs cannot grant project access. Owned non-HTTP command/query entry points repeat the same check before persistence, cache or external effects.

Membership and permission grants are reread from PostgreSQL for each decision. Redis permission/policy snapshots require successful reads and acknowledged writes/invalidation; corruption or outage fails HTTP503. Policy reads refresh persisted state, so an overlapping stale writer cannot weaken it. A post-commit PATCH invalidation failure can return503 after the stronger database policy committed; retries must inspect current state. Fresh requests after revocation commit deny. An already-authorized in-flight operation is not retroactively cancelled.

D-03 approval uses current membership plus `projects:settings` for GET/PATCH; no unaudited project administrator override. Authorized missing-policy reads return the existing default fields without storing a row. Policy PATCH uses the existing scoped unique-slot upsert with only supplied fields plus the trusted actor stamp, preserving disjoint concurrent changes and first-row uniqueness. D-04 compliance remains HTTP 501 unavailable. The project-policy guard remains unmounted; this milestone does not claim universal 2FA/password-policy enforcement.

Existing bounded D-19 same-tenant Session administration checks the current persisted administrator and actual Session/User/Organization target. Required PostgreSQL mutation receipts share the write transaction; protected reads commit the receipt before data release. Audit failure denies/unavailable. No cross-tenant, SYSTEM or emergency privilege is added.

Capabilities without approved authority remain explicitly contained, including organization-wide role mutation, global/system analytics and unimplemented automation effects. Template-based project creation returns501 before writes until status/board/sprint seeding can share the creation transaction; plain creation atomically inserts a fresh server-ID project and canonical lead membership. Board PATCH cannot write nested columns; typed column commands remain available. Existing default permission seeding does not grant every declared feature action; absent grants deny, and role/default provisioning remains explicit product debt. No new seed, migration, dependency or global RBAC framework was added.

All four project analytics routes and their direct query entry points authorize the actual project before cache/data access; sprint risk also resolves the actual sprint. Suggestion issue reads/create/review writes resolve the persisted issue parent and trusted reviewer. Project GitHub mappings require projects:view/update; writes serialize on the scoped active Integration parent, reuse its transaction for ExternalData, and validate the current mapping project before remap/delete. Suggestion collection and aggregate statistics remain HTTP 403/direct 501 until C4 visibility qualification. Search/RAG, recipient and scoring redesign remain deferred.

The real general data cache currently logs `opossum_1.default is not a constructor` and falls back to direct computation; this remains C4 debt. Raw acknowledged Redis snapshots plus real cache call-count assertions establish denial before cache access, not successful general-cache hits. Strict security/RBAC/policy Redis providers are separate and pass their outage/acknowledgement gates.

The two narrow persistence prerequisites are the existing Invite varchar parent comparison and a shallow scoped Release/IssueRelease/Issue detail read that preserves its response shape. Optional post-commit watcher failures are reported without restoring closed tenant scope; recipient eligibility, delivery reliability and C4 work remain open.


---

## 12. Transactions

Transactions belong around business consistency boundaries.

Examples:
- project initialization from template;
- issue-key/counter allocation;
- multi-table workflow mutation;
- operations that update ordering plus ownership/state.

Row locks and TypeORM transaction mechanics belong in persistence adapters.

Application services should request an atomic operation without knowing unnecessary ORM details.

---

## 13. CQRS policy

ZENITH uses **selective CQRS**, not universal CQRS.

Use separate command/query capabilities when:
- read and write responsibilities differ materially;
- a service has become an orchestration god class;
- read models diverge from write models;
- public capabilities benefit from ISP separation.

Do not split a tiny cohesive service just to match Issues/Projects.

---

## 14. Design pattern policy

Patterns are selected by problem.

| Problem | Preferred tool |
|---|---|
| Persistence isolation | Repository / Adapter |
| Cross-module dependency | Port / public contract |
| Cross-aggregate read | Read-model / Query Object |
| Complex mutation surface | Command capability |
| Complex read surface | Query capability |
| Workflow transition rules | Policy / state-machine model |
| Multiple AI providers | Strategy + provider registry/factory |
| External integrations | Adapter / Strategy |
| Decoupled side effects | Domain/application events |
| Long-running/retry work | BullMQ producer/consumer |
| Unreliable external provider | Timeout + retry + circuit breaker |
| Authorization decisions | Policy / Specification |
| Storage/cache alternatives | Adapter / Strategy |

A design pattern is not justified by its name.

---

## 15. Event policy

Events are appropriate when:
- consumers are secondary side effects;
- eventual consistency is acceptable;
- the producer should not know every consumer.

Examples:
- notifications;
- audit/analytics side effects;
- some integration propagation.

Do not use events for operations that require one atomic synchronous consistency boundary.

---

## 16. Queue policy

BullMQ is appropriate for:
- retryable external work;
- file processing;
- report generation;
- email;
- webhook delivery;
- scheduled work;
- AI jobs;
- workloads that need independent concurrency/scaling.

Queue design must specify:
- job identity;
- idempotency;
- retry strategy;
- timeout;
- backoff;
- failure state;
- observability.

Do not queue work merely because it takes “more than N milliseconds.”

---

## 17. External integration architecture

Provider-specific code belongs behind adapters.

Preferred:

```text
IntegrationUseCase
      |
ProviderPort
      |
+-----+------+------+
|            |      |
GitHub      Jira   Slack
```

Provider failure must not destabilize unrelated core functions.

Use bounded retries and circuit breakers where justified.

---

## 18. AI architecture

Preserve the existing provider abstraction where it represents true interchangeability.

Separate:
- provider transport;
- prompt/model invocation;
- output validation;
- business decision/application.

Structured AI output must be validated before becoming trusted application state.

Do not let AI provider SDK types become domain contracts.

---

## 19. Search architecture

Global search is a cross-aggregate read concern.

Target architecture:

```text
SearchController
      |
SearchApplicationService
      |
GlobalSearchReadPort
      |
Postgres/OpenSearch Read Adapter
```

This avoids coupling the search application service to many aggregate repositories.

Search must enforce tenant and visibility boundaries inside the read model.

---

## 20. Analytics/reporting architecture

Transactional writes remain in PostgreSQL.

Read-heavy analytics may use:
- ClickHouse;
- materialized projections;
- purpose-built read models.

Do not move transactional source-of-truth semantics into ClickHouse.

Reports should consume stable read models rather than tightly coupling formatting code to ORM queries.

---

## 21. Type-safety strategy

Current compiler configuration is not fully strict.

Target:
- no new `any`;
- prefer `unknown` and narrowing;
- precise external-response validation;
- stronger compiler/lint rules over time.

Migration must be incremental.

Do not turn on full TypeScript strictness in a refactor if it causes unrelated project-wide churn.

---

## 22. Circular dependency policy

New circular module/service dependencies are prohibited.

Existing `forwardRef` is migration debt.

Preferred resolution order:
1. clarify ownership;
2. introduce narrow consumer-owned or capability-owner contracts;
3. invert the dependency;
4. use events when the dependency is truly asynchronous;
5. split responsibilities only if the boundary is real.

Do not create an artificial shared “god module” to hide cycles.

---

## 23. Microservices decision

### AD-001 — Remain a modular monolith

**Status:** Accepted.

ZENITH remains a modular monolith during backend completion.

### What does not justify extraction

None of these is sufficient:
- many files;
- a large NestJS module;
- hypothetical future traffic;
- desire to appear enterprise;
- another company using microservices.

### Extraction criteria

A module becomes a serious microservice candidate when several of these are true:

1. **Independent scaling**
   - workload needs materially different CPU/memory/concurrency scaling.

2. **Failure isolation**
   - provider or workload failures should not affect the core API.

3. **Independent deployment**
   - the domain changes/releases independently at meaningful frequency.

4. **Stable domain boundary**
   - ownership and contracts are mature.

5. **Independent data ownership**
   - the service can own data without constant cross-service joins/transactions.

6. **Low distributed-transaction pressure**
   - most workflows do not require atomic cross-boundary changes.

7. **Operational maturity**
   - tracing, metrics, deployments, secrets, alerting, and CI are strong enough.

8. **Measured production need**
   - actual evidence shows the monolith/runtime topology is insufficient.

### Likely future extraction candidates

Potential future candidates, if evidence supports them:
- AI/RAG execution;
- file-processing workers;
- notifications/email;
- webhook delivery;
- external integrations;
- search;
- analytics ingestion.

### Domains that should remain together longer

The project-management transactional core should not be split prematurely:
- projects;
- issues;
- boards;
- sprints;
- backlog;
- workflows;
- taxonomy;
- watchers.

These domains have strong consistency and relationship pressure.

---

## 24. Evolution strategy

Future extraction follows:

```text
Clean module boundary
        |
Observed production pressure
        |
Extraction decision
        |
Strangler/evolutionary migration
```

Never:

```text
Messy module
   |
“microservices will fix it”
```

---

## 25. Current architectural reality

The repository already contains mature examples of the intended direction.

### Stronger/more mature areas

Existing architecture work shows useful patterns in areas such as:
- Issues;
- Boards;
- Sprints;
- Backlog;
- Comments;
- Attachments;
- Releases;
- Analytics;
- Reports;
- Notifications;
- Email;
- parts of Projects;
- Invites/API keys/RBAC-style sealed boundaries.

These are references for principles, not templates to copy mechanically.

### Transitional areas

Known migration areas include:
- Workflows;
- Projects;
- Project Templates;
- Search;
- Taxonomy;
- Watchers;
- Revisions;
- Integrations;
- Webhooks;
- AI/RAG persistence boundaries;
- Resource Management;
- User Preferences;
- Onboarding;
- Gamification;
- Telemetry.

The roadmap determines sequencing.

---

## 26. Architecture decisions

### AD-001 — Modular monolith
Accepted. See section 23.

### AD-002 — PostgreSQL is transactional source of truth
Accepted.

### AD-003 — ClickHouse is for analytical workloads
Accepted.

### AD-004 — Redis is infrastructure
Accepted. Redis should not become an accidental domain source of truth unless explicitly designed.

### AD-005 — CQRS is selective
Accepted.

### AD-006 — Module APIs are narrow
Accepted. Other modules consume contracts/tokens/ports rather than concrete internals.

### AD-007 — Persistence details stay behind boundaries
Accepted as target state; migration incomplete.

### AD-008 — Microservice extraction is evidence-driven
Accepted.

### AD-009 — Architecture rules should become executable
Accepted. Important boundaries should be enforced by lint/tests.

### AD-010 — Completion beats maximal abstraction
Accepted.

---

### D-25 — No legacy token/session compatibility window (2026-10-05)

Owner decision: the project has never had users or a deployed user session
estate. Existing development credentials/sessions have no compatibility
guarantee. Malformed, wrong-purpose, unverifiable, expired, revoked, obsolete or
incompatible credentials must be rejected and the client must reauthenticate.
Development sessions may be invalidated. No legacy JWT acceptance, dual-token
period, claim fallback or migration window. Reopen only upon authoritative
evidence of a deployed user/session estate.

### D-26 — Shared-state admission and abuse failure policy (2026-10-06)

Accepted owner decision: security-sensitive admission and abuse controls fail
closed or explicitly unavailable when authoritative shared state cannot be
determined. Failure must never silently broaden access, scope, privilege,
emergency access, API-key admission or abuse allowance. Unavailable, disconnected,
timed-out, corrupt or ambiguous security state is not absence, not revoked,
not limited or allow.

Authentication/token/password/account-security/API-key/admin/access-rule/emergency
operations must not run unmetered during shared-state failure. Ordinary reads may
degrade locally only when explicitly classified as non-security-sensitive, with
no privilege/authorization bypass, no dependence on rate limiting as their primary
security boundary, and bounded tested behavior fitting the existing architecture.
When uncertain, return unavailable. Do not introduce a generic local allow cache.

Recovery rereads authoritative state and respects persisted revocation/limits;
stale local allow decisions must not survive. Statistics/diagnostics return actual
values or explicit unavailable, never fabricated zeros or healthy sentinels.

### D-24 — Local B3 fixture topology (2026-10-06)

**D-24 LOCAL B3 FIXTURE APPROVED; GLOBAL D-24 REMAINS UNRESOLVED.** Owner
authorizes isolated loopback fixtures with synthetic secrets, officially migrated
PostgreSQL, shared Redis and explicitly controlled origins/proxy hops for B3 local
implementation and gates. Record dynamically assigned ports/origins and exact
trusted hops; infer no production proxy count.

This does not certify staging, production proxies/TLS, managed Redis failover,
public ingress, real client-IP topology, remote CI, branch protection or deployment.

---

### D-19 — Bounded C1 implementation approval (2026-10-09)

**APPROVED FOR BOUNDED P0-C1 IMPLEMENTATION — PRODUCTION OPERATING POLICY AND
ROLLOUT STILL OPEN.** The owner directly submitted the retained approval wording
in the [C1 handoff](</Users/kutubuddin/.codex/attachments/5bd4d468-de40-429b-95ee-5a996cbfc8d9/Pasted text.txt>).
PostgreSQL is required durable authority for sensitive privileged audit.
Privileged mutations and acceptance commit atomically on the same connection;
privileged reads require committed attributable acceptance before data release.
Audit failure denies/rolls back; no unaudited emergency/system bypass.
Authority must bind actor, action, target/scope, reason, lifetime and operation
identity. Conflicting replay identity rejects; uncertain commit requires durable
reconciliation. Reuse audit_logs and hold new required records without automatic
deletion. A separately reviewed forward scope/identity migration is permitted
only if necessary; E1 remains frozen and C2 RLS is excluded.

This authorizes bounded implementation/local tests, not rollout, provider calls,
blanket job privileges or later milestones. Production retention, audit readers,
emergency authority, recovery ownership and system allowlists remain open.
Operations lacking individual authority must refuse or return unavailable.

## 27. Architecture review questions

Before approving a non-trivial backend design, ask:

1. Which module owns this capability?
2. Which data does it own?
3. Is tenant scope explicit?
4. Where is authorization enforced?
5. What must be atomic?
6. What may be eventually consistent?
7. Is a new dependency synchronous or asynchronous?
8. Does the caller need a public contract or is a local function sufficient?
9. Does this abstraction hide a technology or protect a real business boundary?
10. What happens on retry?
11. What happens on partial failure?
12. How is this tested?
13. How is this observed in production?
14. Does this introduce a circular dependency?
15. Would this make future extraction easier because the boundary is cleaner—or harder because it adds distributed coupling?

If these cannot be answered, the design is not ready.

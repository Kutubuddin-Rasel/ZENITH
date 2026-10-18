# P0-D2 — Secret protection and safe failures

This records the bounded implementation of the owner-approved D2 plan on
`p0-d2-secret-protection`, starting at accepted D1 documentation HEAD
`5546e358db307b8c8bf7a79257127b718ab131cd`. The implementation and acceptance report
are separate commits; main is unchanged. The [A–Z report](2026-10-18-d2-acceptance.md)
contains exact executable, gates, independent review and qualification limits.

## Scope and owner decisions

Public integration responses omit `authConfig` entirely. Outside production,
absent `ENCRYPTION_MASTER_KEY` makes dependent cryptographic operations unavailable
while unrelated features remain available. Production still refuses startup.

The pre-edit source-to-sink inventory, exact manifest and six bounded addenda
cover integration CRUD/readers/providers, authentication and invitation relations,
SAML models, HTTP serialization, both encryption implementations, request/audit/SQL
logging, telemetry and permitted account-email queues. No new dependency, physical
schema migration, RLS/grant change, SAML repository wiring or worker authority is
introduced. The existing tenant ownership map gains only WebhookLog's owning
webhook edge so its authorized log reader can execute valid scoped SQL.

## External and internal representations

Integration create/list/detail/update return a feature-owned metadata view with
allowlisted nested configuration. Credentials, deprecated encrypted token columns,
private webhook URLs, raw relations and unexpected provider objects are omitted.
Historical health errors become fixed diagnostics; sync-log details admit only
bounded counters. Write-only credentials, private URLs and omitted operational settings survive
unrelated updates and ordinary public-view UI saves.
Token refresh persists new credentials before metadata-only health updates, so a
stale full entity cannot restore old tokens. D1 installation updates remain metadata
only. Scoped internal consumers retain the encrypted entity and decrypt only for
their authorized provider operation.

User, session, two-factor, invitation and webhook models have public allowlists in
addition to owning transport mappings. Class-transformer and JSON use those views.
An enumerable symbol carries the mapper through an entity spread into the global
response interceptor, including nested arrays and pagination. Internal string
properties and persisted columns remain available; structured cloning ignores the
transient symbol. This does not classify arbitrary free text or replace explicit
mapping for manually constructed objects outside the registered response pipeline.
Existing authentication, enrollment, refresh and deliberate one-time issuance
contracts remain intentional release boundaries.

Every SAML login, provisioning, configuration and metadata path remains unavailable
under B1/D-02. Its model excludes private fields from public serialization. Existing
private storage is untouched: no bulk encryption, repository wiring, federation
reenablement or production private-data migration is claimed.

## Cryptographic compatibility and unavailable states

Common credential encryption keeps AES-256-GCM and the exact unversioned
`base64(iv):base64(tag):base64(ciphertext)` envelope. The separate master-key module
keeps its hex/AAD envelopes, `zenith-pm` AAD and supported current, retired and
unversioned reads. Full hexadecimal keys, key versions and retired-key configuration
are validated without echoing supplied values. Unknown versions, malformed or
unauthenticated envelopes and unavailable keys fail explicitly. No temporary master
key, plaintext substitution or original-ciphertext fallback is used.

Supported provider credential fields are encrypted on new writes. Google, Teams,
Jira and Trello readers decrypt before transport. Unsupported plaintext legacy
credentials fail pending authorized replacement; they are not silently rewritten.
Compatibility is proved with synthetic old/new ciphertext, retained synthetic keys,
dump/restore into an isolated destination and ordinary non-owner reads. E1/C2
migration history and exact catalog remain unchanged. Real key ownership, rotation,
backup policy and data operations remain D-24 qualification work.

## Safe diagnostics at release and persistence

Credential failures emit fixed diagnostic codes/messages with bounded operation,
status and validated correlation metadata. HTTP filters preserve safe statuses and
approved public codes; validation returns fields without submitted secret values.
Pino, correlation context, audit diagnostics and provider adapters exclude raw
exception messages, stacks, causes and provider bodies. Database logging excludes
SQL and parameter contents. URL protection covers callback query/header/cookie,
authentication/recovery/invitation token paths and absolute provider URLs.

The trace exporter projects a safe copy of span names, status, exception events,
links, resource data and nested attributes. Metrics use registered route templates
or `UNKNOWN_ROUTE`. This removes secret-bearing labels without changing route
admission or provider effects.

Permitted invitation/recovery email producers encrypt links using existing common
encryption. The authorized consumer decrypts a local copy and never rewrites job
data. Before BullMQ persists a failed reason/stack, the consumer throws the fixed
`ACCOUNT_EMAIL_DELIVERY_FAILED` error. Retry behavior is retained. SYSTEM, private
delivery, integration-sync and billing containment is unchanged.

## Verification and remaining work

The author gates retain all 1,491 inherited identities and pass 1,095 UNIT, 296 INT,
7 composition and 188 broader E2E bodies on Node 22.23.2/npm 10.9.8 with separate
fixture setup and ordinary `zenith_c2_app` execution on loopback PG17/Redis.
The original integration response failure passes unchanged. Fresh independent
canaries, verdict, any rejected candidates and final owned teardown are recorded
in the acceptance report; this design record alone is not acceptance.

The inherited public organization-invitation lookup lacks a C2 pre-tenant admission
capability and returns 404 on the accepted baseline. That result is not counted as
a D2 security denial or successful projection. Authorized scoped readers are tested;
a broader admission design requires separate work.

D-02 trust/provisioning, D-24 production topology and real key/data operations,
D-17/F4 delivery/billing, D-14 provider/AI approval, D-19 operating policy,
SYSTEM/global jobs, broader Session-ID compatibility, remote CI, D3 and later
milestones remain unqualified. No push, main integration or deployment occurred.

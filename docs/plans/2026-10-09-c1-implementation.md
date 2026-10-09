# P0-C1 implementation contract

Status: **DONE/BLOCKED — INDEPENDENTLY ACCEPTED**. Starting branch `codex/p0-c1-tenant-isolation`, HEAD
`b99aeeed2778159a73cf9f7917d77d27b450e99d`; main remains accepted B3
`395d9d12ee92fdfee88425ef5c426ebd1851c9c4`. No accepted history rewrite,
merge, push, deployment or external provider access.

The owner directly submitted the [2026-10-09 approval handoff](</Users/kutubuddin/.codex/attachments/5bd4d468-de40-429b-95ee-5a996cbfc8d9/Pasted text.txt>).
D-19 is **APPROVED FOR BOUNDED P0-C1 IMPLEMENTATION — PRODUCTION OPERATING
POLICY AND ROLLOUT STILL OPEN**. PostgreSQL acceptance is mandatory; privileged
mutations share the audit transaction; privileged reads await committed
acceptance; audit failure denies; new required records are retained. No system
operation allowlist, emergency authority, production readers, permanent retention
or rollout approval was supplied. Missing individual authority therefore refuses.

## Boundaries and alternatives

Reuse TenantRepositoryFactory, tenant CLS and current repository adapters.
Protected read builders add persisted ownership while assembling SQL, enclosing
caller predicates in parentheses. Only read capabilities are exposed; raw
manager/connection access, write conversion and unsupported subqueries refuse.
Mapped joined aliases receive their own ownership constraints. Direct adapters
use the same factory rather than silently retaining their raw repository.

Mutation validation and the write use the same transaction. Lock persisted
targets and referenced owners; validate partial-ID writes against stored rows,
reject foreign parents and bound bulk mutations to the locked identity set.
Preserve feature authorization; this does not redefine project roles.

Replace ambient bypass with refusal. Required audit acceptance is a focused
transaction-capable audit port; acceptance itself grants no authority. Approved
tenant operations remain scoped, and unresolved global/system operations remain
unavailable. Read acceptance must commit before release. Stable operation UUIDs
use the existing audit primary key, binding actor/action/tenant/target in validated
metadata. Hold required records and make cleanup honor retained rows.

The existing tenant-only schema suffices while SYSTEM discovery has no approved
authority. No forward migration is planned. Add one only with demonstrated
necessity and a pre-edit addendum, with all requested MIG/recovery gates.

Alternative outer predicates remain replaceable. A global ORM monkey-patch would
hide ownership and broaden compatibility risk. RLS belongs to C2. None is used.

## Frozen scope and verification

The [implementation manifest](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/IMPLEMENTATION_MANIFEST.json)
freezes 58 paths before production editing. Every expansion needs a pre-edit
addendum. The original [45-case mapping](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c1-implementation/CASE_TO_FIX.json)
retains before-fix results and requires explicit after-fix disposition. New tests
belong in discoverable repository suites. All 13 original passing cases remain.

Read AGENTS, requirements, architecture, roadmap, C1/D18/D19/T/U/V and the previous
readiness/evidence package. The prior inventory is reused without another general
audit. Current affected source, direct consumers, provider/module wiring, tests,
ownership, queues and transaction boundaries are inspected before their edits.

Gates: non-mutating lint/boundaries, build, both typechecks and scripts, full UNIT
with identity retention, DISC, real non-owner PostgreSQL INT/SEC/CONC, affected
whole-App HTTP/E2E, and one final fresh independent read-only security review.
Existing D1/D2 failures stay separately attributed. No VERIFIED claim.

Evidence is append-only under `zenith-continuation/c1-implementation/`; the old
readiness artifacts remain unchanged. Owned fixtures use official E1 migrations,
loopback ports, synthetic credentials and a non-owner app role. Teardown includes
owned resources and child processes; no forced test success or forceExit.

## Final local implementation checkpoint

Initial executable `82fdda6ab00a6a49f8975b0c2089fe40f1455a73` passed its finite
local selection but failed the independent full review: F1 reproduced legacy
Session disclosure/mutation. Corrected executable
`ad0c9279cf24226b67b78b85e134fed94736404a` passes the affected local gates and
focused independent acceptance. [Complete A–Z record](2026-10-09-c1-acceptance.md)
contains the original and corrected evidence, exact commands, counts and residual
policy. One inseparable core functional commit plus one eight-path bounded Session
correction preserves coherent history; no separately tested intermediate stages
are invented. Backend/source hashes identify the reviewed executable separately
from the final documentation HEAD. All original 45 outcomes pass; no unsupported
SYSTEM positive. Initial manifest/addenda and two late declarations remain
explicit. Owned fixture/process cleanup is complete. Production qualification
remains incomplete; no VERIFIED or later-milestone implementation.

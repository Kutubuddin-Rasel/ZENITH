# P0-C4 readiness and bounded design

Status: P0-C4 DONE/BLOCKED — INDEPENDENTLY ACCEPTED (2026-10-14).
Base: `eba415a7a5662a1d119f0192ed1ebbb53986d15f`;
branch: `p0-c4-sensitive-visibility`. Main, accepted history, migrations,
dependencies and production infrastructure remain outside this change.

This preserves the original readiness/design decisions. Final implementation,
all original independent findings and same-context corrections, exact accepted
source, gates, teardown and residual policies are recorded in the
[complete A–Z acceptance record](2026-10-11-c4-acceptance.md). No main integration,
push, deployment or later milestone is authorized by this acceptance.

The owner handoff is the C4 card and decision contract. BR-001/003/220/240/300/
310/503/511/903 and the accepted C1/C2/C3 records govern the work. The standalone
master-plan Sections T/U/V were not found in the supplied attachments or committed
documents; the handoff's explicit gates and final T/U/V reporting requirements are
retained. D-14 is unresolved. D-19 permits only the already accepted bounded
individual Session audit operations; it grants no worker/SYSTEM authority.

Evidence root: [/c4](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c4).
`FROZEN_SCOPE_R1.json` declares every intended source/test/config/doc path with
its original hash. Later necessary paths require a numbered pre-edit addendum.
`STARTING_GIT.json`, `DEPENDENCY_PARITY.json` and `baseline-r1-SOURCE.json` retain
the baseline. Synthetic PG17/pgvector and Redis7.4 fixtures are disposable,
loopback only, tmpfs backed, migrated through unchanged E1+C2. Owner setup and
non-owner application connections are distinct. No ambient `.env` is copied.

## Design

Use the existing typed persisted-target reader and current permission policy.
Shared canonical project cache data plus fresh authority at release is preferable
to a second permission cache or per-user copies that still become stale. Board
keys bind tenant/project/board; cached children are revalidated and no URL-only
controller cache may bypass the service. General Redis failure can be a miss;
unavailable current authority remains unavailable. C3's strict cache is unchanged.
Project summaries and reports also recheck before releasing prepared/cached data.

For search, remove result-cache release rather than add an invalidation system.
The existing PG full-text column supplies candidates; current typed authority
supplies permitted project sets for SQL rows AND counts before pagination.
Recheck sets and returned resources after preparation. Fix the demonstrated rank
pagination prerequisite narrowly. Unapproved personnel-directory/team/global
projections remain unavailable. Existing explicit project resource permissions
can protect project forecasts/ROI; they cannot authorize another project's staff
capacity, conflicts or organization-wide statistics. Preserve algorithms.

For RAG, add document/segment parent resolution to C3's fixed reader and test it
with synthetic local rows/vectors. Private retrieval, ingestion, completion,
reranking, streaming and queued AI stay explicitly unavailable under D-14,
including direct entry points and configured provider credentials. A legacy
organization boolean/cache is not approval. Record zero transport attempts.

For recipients, reuse the same target/membership/grant decision for a distinct
current recipient within a trusted individual tenant context; never impersonate
the recipient or open a SYSTEM scope. One notifications-local context mapper
binds actual resources and current watcher subscriptions. Check before staging,
after preparation and immediately before socket/transport release. Inbox rows
and cursors contain only currently permitted notifications. Delayed jobs without
approved individual context skip truthfully; generic/report email and webhook
audiences lacking a revocable authority contract remain contained. Token-link
and invitation email contracts are preserved. Signed report-link issuance is
contained; already issued external URLs cannot be retroactively withdrawn here.

## Verification and limits

Keep immutable failure and pass logs, actual cache values and delegated operation
counts. Execute membership/grant/deletion/transfer negatives, cache corruption/
outage/DEL failure, population-versus-revocation barriers, mixed search counts,
report preparation-versus-revocation, document ownership, queued recipient
revocation and retries. Distinguish application scheduling barriers from PG
locks and enqueue from delivery. Transport recorders replace outbound I/O only;
actual security providers, C2 connection and AppModule stay registered.

Official lint/build/types/discovery, full UNIT/composition/INT, affected and
broader E2E follow. Retain C3's 913 UNIT/215 INT/116 affected E2E instances as
multisets, with any intentional stronger containment expectation documented.
Only inherited D1/D2 may remain in broader E2E. One fresh independent reviewer
runs after author gates; the same reviewer rechecks any material correction.
Then close apps/pools/Redis/workers, remove only owned containers/network, verify
ports and retain artifacts. No VERIFIED claim, merge, push, deploy or C5.

# P0-A3 storage bootstrap correction

Accepted E1 base: `45475988877a63c2fca50ed81e62f329bfc8d7b7`.
Local main is fast-forwarded to that exact tree. E1 remains DONE/BLOCKED.

## Root cause and bounded design

`AppModule -> AttachmentsModule -> StorageModule.forRoot()` chooses the
configured adapter, but also registers all three concrete adapters eagerly.
`AppModule -> EmailModule -> S3DownloadLinkAdapter -> S3StorageProvider` and
`AppModule -> ReportsModule -> ScheduledReportsProcessor -> S3StorageProvider`
independently require S3 bucket/region/credentials during construction.

Removing only attachment registrations cannot fix the other two paths. Moving
reports to local storage would change their S3 streaming and emailed signed-link
contract. Instead, the existing attachment token constructs only its selected
adapter, rejects unsupported selections, and preserves the default local mode.
Report upload and download consumers inject one memoized S3 factory per owner
module. Those factories defer S3 construction until an actual report operation;
the S3 implementation and its validation, object policy, TTL, multipart upload
and retry behavior remain unchanged. This is constructor injection, with no
service locator or new global module. Missing report S3 config fails the report
operation honestly, before S3 network effects.

## Verification

Before/after selection regressions exercise real Nest module construction;
synthetic S3 construction needs no provider account/network. Report factory
tests must prove no S3 config reads at boot, honest operation failure without
configuration, memoization, upload delegation and exact signed-link TTL.
Unchanged whole-App E2E discovery runs with migrated disposable PG17/pgvector,
Redis, local storage, no AWS/S3 values or storage/security provider overrides.
Actual executed bodies and resource teardown are mandatory. Full read-only
lint, build, both typechecks, units and discovery precede a separate fresh
read-only acceptance reviewer. B2 cannot start without its SAFE verdict.

The first corrected application run reached real module initialization and
exposed a missing synthetic `ENCRYPTION_KEY` for OAuth credential encryption,
plus the five-second default hook timeout during cold AppModule construction.
The fixture supplies that required synthetic key alongside the separate master
key, and the E2E configuration bounds hooks/bodies at 30 seconds. No production
encryption behavior, test assertion, discovered suite or security control changes.

After real application close, an external async-resource trace identified only
six referenced five-second `AuditLogsWorker` flush intervals (two existing worker
registrations per application). No TCP sockets remained. Section 15's teardown
gate requires a bounded module-destroy hook that clears each worker's own timer.
One real Nest-module regression first fails on the old worker. Audit buffering,
flush, retry/delivery and duplicate registration policy remain separate owner debt.

Remaining E1 debt: Projects hard-removal versus soft-delete, Search rank alias,
C1/C2 tenant/fail-open/RLS, P5-03 document vectors, release attachment uploader
NOT NULL versus SET NULL. Remote CI remains unexecuted. This correction does
not change E1 or claim those owners complete.

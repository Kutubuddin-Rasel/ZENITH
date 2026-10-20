# P0-D3 A–Z acceptance report

Actual completion date: 2026-10-20; executable/gates completed 2026-10-19. Status: **P0-D3 DONE/BLOCKED — INDEPENDENTLY ACCEPTED**.

Owner-selected safe containment implements D3.1/D3.2 without approving production
formats, scanning, public avatars or deployment. This is never VERIFIED.

Evidence bundle: `/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3`.
Key records: [gates](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/AUTHOR_GATES_R17.json), [identities](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/FINAL_IDENTITY_RETENTION_R17.json), [catalog parity](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/CATALOG_PARITY_R2.json).
Artifact names below refer to retained files there; the source/gate/review/teardown
receipts are hash-bound in the evidence index. Earlier failed attempts remain. The independent first candidate and F1 rejection
are retained without history rewriting.

## A. Starting Git state

Clean local main and the D2 branch both equalled accepted documentation HEAD
`c6d1269be039eca0aafa6f64decb8e076f556a3f`. Reviewed D2 executable
`efcaae975702ea4f6774b84b8b1e075ef2705de4` descends from D1
`5546e358db307b8c8bf7a79257127b718ab131cd`; its backend/source trees match the
five-change documentation-only D2 head. Fresh fetch completed; origin/main
`d1e5af0adcc92a7681b1ba77cc4333384aa622b4` remained an ancestor. No active writer
or lock conflict was found. D2 integration was a verified no-op, with no merge.
The neutral `p0-d3-secure-file-content` branch starts at that exact accepted base.
`D2_INTEGRATION_NOOP.json` retains each integrity command and human Git identity.

## B. Authoritative requirements

AGENTS.md and BACKEND_REQUIREMENTS/ARCHITECTURE/ROADMAP govern this work.
BR-003 requires actual target authority, BR-005 safe DB/external-effect atomicity,
BR-210 private attachment metadata/bytes and fail-safe scanning, and BR-801
boundary/application validation. D-15 remains unresolved. Existing code allowlists
confer no production-format, scanner or public-avatar authority.

## C. Definition of Ready

The owner handoff, retained external master plan, accepted predecessor provenance,
52-test focused baseline, registered route/direct-consumer inventory and scoped
fixture authority established readiness. Source, callers, serializers, module
wiring, transactions, tenant/role checks and storage effects were inspected before
edits. Positive pipeline coverage uses an explicit test-only ASCII fixture policy;
production policy remains unavailable without an environment enablement switch.

## D. Frozen scope

`FROZEN_SCOPE_R1.json`, `SOURCE_TO_SINK_R1.md` and pre-edit addenda R1–R14 retain
paths, hashes, callers, direct consumers, configuration, tests, fixtures, evidence
scripts and documents. `FINAL_CHANGED_MANIFEST_R17.json` binds all 50 executable
paths to predeclared scope and gated input hashes. Additional bounded prerequisites
include scalar history ownership casting, model projection support, separate
AppModule E2E contexts and guarded replayable S3 fixture tooling.

The inventory covers project/issue/release/sprint/comment attachments, avatar,
both release-write paths, metadata/history/download/delete, storage adapters and
registered CSV import. The duplicate import controller remains unregistered.

## E. Baseline reproduction

The original focused baseline passed six suites/52 cases. Actual unchanged
AppModule and migrated infrastructure released a historical synthetic script body
without validation/scanning; BASELINE_D3 receipts retain status, headers, hashes,
released-byte counts and DB after-state. Reader-role upload attempts returned 403
and are not counted as upload characterization. A properly authorized upload
reached an inherited sanitize-filename default-import crash; that failed attempt
and exit 1 are retained separately and never called security denial.

Before correction, two actual direct-command probes associated bytes with an
unauthorized same-org project via a project parentId alias and context mutation
during scanning. `CONTEXT_CHARACTERIZATION_R1.json` preserves both writes and
cleanup; the metadata query correctly denied 403 and is not described as a leak.
History-reader failure and TypeORM deletion-ID mutation were also reproduced.
The retained earlier history-type inference is explicitly superseded by the
actual varchar projectId/UUID project join diagnosis in correction R2.

## F. Content validation

The authorized application command owns validation and scanning; controllers are
not the sole defense. It snapshots bounded bytes, reuses the installed detector,
and requires an explicit full policy validator, accepted MIME agreement and CLEAN.
A signature alone grants no approval. Filename, extension, MIME, supplied paths,
keys and claimed scan verdicts confer no trust. Unsupported/corrupt/active formats
reject. The synthetic policy accepts a narrow ASCII grammar only in test harnesses;
it does not certify any production format.

## G. Request limits

Attachment intake has 10 MiB/file, one file, no fields, bounded multipart parts,
field names/values and header pairs. Registered CSV intake bounds 5 MiB before
complete buffering; import logic is preserved, with no source storage/serving.
Unapproved avatar/release writes reject before staging, including oversized bodies;
prior 5/50 MiB ceilings grant no enablement. Real HTTP oversized/multiple/field/part
cases assert rejection, zero additional scans and unchanged DB/storage.

## H. Path and object identity

Keys are strict server UUIDs; traversal, absolute/remote substitution, separators,
symlinks, hardlinks and special files reject. No basename repair is used. Local
writes create new objects exclusively with private permissions. Local reads verify
the storage root and open no-follow/nonblocking regular-file descriptors, capture
bounded bytes and check descriptor state. Real filesystem and private S3-compatible
SDK cases cover forged keys, absent objects, write failure and cleanup.

## I. Avatar safety

Avatar upload is explicitly unavailable before buffering/profile/provider writes.
It returns no unusable successful public URL. Anonymous `/uploads` stays disabled.
Public-avatar enablement and production hosting/CDN policy remain D-15 decisions.

## J. Release assets

Dedicated release and alternate generic release-target writes remain unavailable,
including direct application calls. Actual existing resource authorization is
retained. Public legacy metadata maps omit filename/path/capability/raw relations
and handle existing bigint file sizes. No old physical release files are migrated.

## K. Private attachments

Upload authorizes the actual target before content processing and again around
association. Scalar context/file metadata are captured before awaits; project
association always uses the authorized projectId, never an unrelated parentId.
The four permitted synthetic fixture target pipelines execute real guards,
validation, scanner and storage; release remains contained. Metadata/history and
internal/download readers maintain tenant/current-role checks. Positive reads,
insufficient role, same-org/cross-org, revocation and authority-outage tests prove
actual behavior rather than treating missing setup/unrelated 500 as denials.

## L. Scanner behavior

The existing scanner now owns its bounded ClamAV INSTREAM socket, normalizes
CLEAN/INFECTED/ERROR/TIMEOUT/UNAVAILABLE/UNSUPPORTED and permits only a complete
explicit CLEAN. Disabled, null, malformed, unexpected, exception and connection
failure outcomes reject. The real 30-second ceiling closes the socket; delayed
CLEAN cannot publish. The strengthened inherited disabled-scanner identity now
requires rejection. Controlled transport verifies protocol/lifecycle behavior,
without claiming production malware efficacy.

## M. Scan-to-object identity

Validation, scanner and storage consume one captured Buffer. Controlled overlaps
mutate the caller Buffer/context during scanning, replace the pathname after
scanning, delay CLEAN and cancel real HTTP operations. Stored and delivered hashes
match accepted snapshots; a corrupt replacement is revalidated and rejected on
the next request. Streaming never reopens the accepted pathname.

## N. Quarantine/publication

Server-generated private objects can precede association; ordinary readers gain
no metadata route/capability until metadata/history commit. Current authority,
transaction and cancellation checks precede publication. There is no scan-state
schema, public quarantine route, signed authority or new storage-provider choice.

## O. Storage/DB compensation

Publication is storage followed by a metadata/history transaction, with scoped
compensation after failure. Tests record DB and storage after-state independently
for rollback, revocation, cancellation, partial/failed writes and failed cleanup.
Delete commits metadata/history first, then attempts reclamation; physical cleanup
failure does not fabricate metadata failure or success of reclamation. TypeORM's
cleared primary key is no longer used for the deletion history entry.

## P. Orphan handling

Failed reclamation emits FILE_RECLAMATION_FAILED, bounded operation and hashed
object reference, with no raw key/path/provider failure. Tests prove inaccessible
residual bytes and scoped fixture recovery. This is a safe recovery receipt, not
a complete orphan inventory/retention system. No sweeper/global worker is added.

## Q. Private delivery

Existing local files are captured through a verified descriptor, validated and
scanned at every download; historical rows do not imply cleanliness. Authority and
object identity are checked again before headers/bytes. Delivery uses validated
MIME, fixed safe attachment disposition, nosniff, private/no-store and snapshot
length. C4 positive bytes and revocation assertions remain. Cancellation closes
owned resources, and races record actual released-byte counts. Already emitted
bytes cannot be recalled.

## R. Capability URLs

Public metadata omits physical paths, provider keys, capability URLs and raw
relations. Remote attachment downloads explicitly remain unavailable. Separate
contained report storage/signing behavior stays unchanged; there is no new signed
capability or claim of revoking an issued provider capability.

The initial independent review found request-supplied private upload keys in Pino
and HTTP error paths. The shared URL helper now redacts the whole private suffix,
including encoded separators/prefixed paths. The before-fix real HTTP/Pino failure
and unchanged-helper reproduction remain; actual HTTP and captured Pino regression
assertions bind the corrected behavior.

## S. Quality gates

Final snapshot candidate-r17 uses Node22.23.2/npm10.9.8 with clean locked npm-ci
artifact and no ambient .env. Lint, build, production/full typechecks and discovery
exit 0; lint retains six inherited warnings. Discovery owns every unit,
composition, integration and E2E file. Final gate receipts bind exact commands,
source hashes, natural exits and execution bodies. A wrong script-name invocation
and two formatting errors were corrected; their original failures remain.

## T. Unit/composition

Final UNIT: 157 suites / 1,135 passed. Composition: 2 suites / 7 passed.
`FINAL_IDENTITY_RETENTION_R17.json` compares file/full-name/multiplicity, verifies
all bodies and retains all 1,586 accepted D2 identities, including the inherited 1,491.
No skipped, todo, pending or setup/runtime-error bodies occur in accepted final gates.
The final aggregate is 1,666 cases. Some whole-application gates print Jest's delayed
exit advisory, then exit naturally; forceExit is never used.

## U. Real integration/STORE

Final INT: 13 suites / 320 passed using actual AppModule and ordinary
zenith_c2_app, separate demoted owner/fixture setup, owned loopback PG17/pgvector,
Redis, real local storage and controlled scanner sockets. Official E1/C2 migrations
are used. The owned private S3-compatible fixture exercises real AWS SDK put/get,
anonymous rejection, byte equality, injected write/delete failures and scoped
recovery. External S3rver3.7.1 is pinned outside repo dependencies; no production
endpoint/credentials or CI packaging was introduced. Its partial SigV4/conditional
semantics, Cloudinary and production vendor/storage/CDN behavior are unqualified.
All catalog sections equal baseline: 84 tables, 79 RLS, 316 exact policies, 330 grants,
16 helpers, 2 migrations. No physical schema or migration-history change occurred.

## V. Security and E2E

Final broader E2E: 13 suites / 204 passed through real guards, filters, serializers,
HTTP intake and application logic. D3 matrices cover corrupt/spoofed/active content,
byte/count limits, unsafe paths/keys/links, every scanner failure category, absent
objects, authority failures, rollback and inaccessible failed-cleanup residue.
Controlled overlaps cover revocation before publication/release, duplicate uploads,
late scanner completion, cancellation, pathname replacement and deletion/download.
Output status/headers/bytes and persistence/storage after-state are separate.

## W. Preservation

All B1/B2/B3/C1/C2/C3/C4/D1/D2 accepted identities remain. SAML stays unavailable;
identity/session invalidation, shared-state admission, non-owner RLS, actual-target
authorization, protected-read release, callback suppression and safe-secret/error
contracts stay active. E1/C2 history/catalogs and D-19 Session audit authority are
unchanged. No new SYSTEM/global worker, real provider, billing/private-delivery
or broader Session-ID authority is granted. C2's shared-credential arbitrary-SQL
tenant-setting limit remains; no cryptographic database identity is claimed.

## X. Git and source provenance

Retained rejected candidate: `9c625fd83f3aa4388ab79ae412ceb6d37db80915`.
Corrected executable: `344d2665bcaf67d164a1335b8a2f38673892f20e` (human configured author/committer; parent is retained rejected D3 candidate).
Backend tree: `2b9fcb82326826cb97c8c0e45e1026bb168d2877`. Source tree: `4807f92b4b9092282eff9d17b80fd79c49aad1f1`.
`EXECUTABLE_PROVENANCE_R2.json`, source receipts, gate inputs and the changed-file
manifest bind the executable. Source blobs and SOURCE_ARCHIVE_R1/R2 preserve failed/baseline/final candidate
inputs by SHA256. The separate five-file documentation-only commit retains these
exact backend/source trees. Its SHA is recorded in the final delivery receipt;
there is no self-referential documentation SHA claim. Main/D2 remain unchanged.

## Y. Independent review

One fresh reviewer context began after author gates and the initial executable
commit. It independently assessed all 37 categories and performed all 14 required
adversarial scenarios, with 29 passing fresh groups, a full independent UNIT run,
actual output/DB/storage evidence, live catalog parity and all inherited identities.
It rejected `9c625fd83f3aa4388ab79ae412ceb6d37db80915` solely for F1: a supplied
private upload key reached registered Pino and the error path, while file bytes
remained denied. The original rejection, real failing regression and raw synthetic
probe evidence remain in [review R1](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/independent-r1/REVIEW_R1.md).

After pre-edit addendum R11, the bounded correction retained that parent and all
1,660 initial test identities, added six URL cases, strengthened the actual HTTP
case and reran every author gate. The SAME reviewer independently rechecked the
three-file delta, 1,333 source inputs, all 50 changed hashes, all nine gate/log
hashes, 1,666 passing identities, 1,586 accepted D2 and 1,491 earlier identities,
and all 11 catalog sections. The original unchanged failing script passes on two
fresh corrected canaries; matching actual Pino logs and error paths omit both keys.
Seventeen extra URL preservation assertions and two affected suites/15 tests pass.
The first corrected native run completed before the usage-limit interruption;
its preserved receipt was recovered and another fresh run completed October 20.

Exact executable verdict: **SAFE TO ACCEPT AS P0-D3 DONE/BLOCKED** in
[review R2](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/independent-r1/REVIEW_R2.md). Full corrected author gates were
independently inspected as immutable execution; the reviewer does not claim a
second independent full INT/E2E rerun. The original full independent UNIT and
adversarial STORE/pipeline results remain evidence for unchanged paths. The final
same-context delivery verdict and documentation HEAD are recorded after the
separate documentation commit in `FINAL_DELIVERY_R1.json`, avoiding a
self-referential documentation SHA in this report.

Owned teardown verifies zero application PG/Redis clients and all 91 recorded
author child PIDs absent. Reviewer closure receipts separately verify its original
12 and correction four recorded children/canaries closed, without forceExit.
Four exact labelled containers and two exact networks were removed; all eight
current/earlier fixture ports refuse connections. Sixteen identified runtime
upload/object directories were removed. Three unrelated Kori containers retain
the same IDs, images, running/healthy state and names. Hash-addressed evidence,
source snapshots and the locked dependency artifact remain for replay.

The canonical S3 process had already exited during the interruption, without a
retained natural-close receipt; the cause/signal is unproven. The current PID was
absent and port refused, its exact owned residual control directory was verified
against the saved ownership/hash proof and reclaimed. No historical natural-close
claim or new STORE result is inferred. Earlier completed STORE results remain.
[Teardown](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/TEARDOWN_R1.json),
[execution receipt](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/TEARDOWN_EXECUTION_R1.json),
[interruption audit](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/S3_INTERRUPTION_AUDIT_R1.json) and
[scoped recovery](/Users/kutubuddin/.codex/visualizations/2026/10/18/01a14e73-6c8c-7283-a564-3ae7123658b1/zenith-p0-d3/S3_RESIDUAL_RECLAMATION_R1.json) preserve this distinction.

## Z. Final status and next action

**P0-D3 DONE/BLOCKED — INDEPENDENTLY ACCEPTED**. The bounded containment implementation is accepted only to the
extent supported by the independent verdict and retained evidence. No VERIFIED or
production-readiness claim is made. The owner may review the exact D3 branch and
report. Push, D3 main integration, deployment and later milestones require separate
instruction. Production format/scanner/public-avatar enablement still needs D-15.

| Residual boundary | Remaining authority/evidence |
|---|---|
| D-15 content/scanner/public avatars | No approved production formats/scanner/public avatars; capabilities stay unavailable |
| Production malware scanner | Configuration, efficacy, signatures, capacity, monitoring and rollout unqualified |
| Storage/CDN/signed capabilities | Production S3/Cloudinary/CDN controls, vendor semantics and capability lifecycle unqualified |
| Remote attachment download | Explicitly unavailable; no delivery expansion |
| Full orphan retention | Scoped safe failure receipts/manual recovery only; no inventory/sweeper/retention system |
| D-02 SAML | Contained; federation/trust/provisioning unapproved |
| D-14 AI | Consent/provider approval remains open |
| D-17/F4 | Business delivery/billing guarantees remain open |
| D-19 operations | Bounded audit preserved; production operating/retention policy open |
| D-24 | Production topology, TLS, pooler, failover, real keys/data and operations unqualified |
| SYSTEM/global workers | Existing containment remains; no added authority |
| Session-ID compatibility | Broader unified compatibility unresolved |
| Inherited invitation admission | Public pre-tenant C2 admission gap remains; unrelated 404 is no denial evidence |
| P0-F1 and later milestones | Not executed |
| Remote CI/deployment | No push, main integration or deployment; remote execution unqualified |

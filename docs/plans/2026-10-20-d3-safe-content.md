# P0-D3 — Safe uploaded content and private delivery

Date: 2026-10-20. Owner-approved safe-containment implementation of D3.1/D3.2.
D-15 remains unresolved. This document approves no production format, malware
scanner, public avatar, storage provider, signed-link expansion or deployment.

## Starting authority and scope

The neutral branch `p0-d3-secure-file-content` starts at accepted local main
`c6d1269be039eca0aafa6f64decb8e076f556a3f`. D2 integration was a verified no-op;
no merge occurred. Main and the D2 branch remain there. The frozen manifest,
source-to-sink inventory and pre-edit addenda live in the immutable D3 evidence
bundle linked from the acceptance report.

The registered surface comprises five generic attachment targets (project,
issue, release, sprint, comment), avatar upload, both release-write entry paths,
attachment metadata/history/download/deletion, the shared storage adapters and
the registered issue CSV import. The duplicate import controller remains
unregistered. Separate report storage/signing is retained.

## Policy and application boundary

Production binds an unavailable content policy, without an enabling environment
switch. Avatar and release writes reject before staging or provider effects.
Other attachment intake rejects before buffering when policy is unavailable.
Direct commands independently authorize the actual target before content work.
They capture scalar context and file metadata before awaits; project targets
always select their authorized project ID, ignoring a supplied nested-parent
alias. Current authority is checked again before association and return.

The command copies a bounded Buffer once. The existing file-type detector
provides signature evidence to an explicit full-format policy validator. Declared
MIME must agree with accepted MIME; names, extensions and claimed scan results
confer no authority. Unsupported formats reject. Tests inject a documented ASCII
fixture grammar only through the application harness; it cannot be enabled by
production configuration and is no production-format approval.

The existing scanner owns a bounded ClamAV INSTREAM socket. It normalizes CLEAN,
INFECTED, ERROR, TIMEOUT, UNAVAILABLE and UNSUPPORTED; only a complete explicit
CLEAN permits publication. Disabled scanning, null/malformed replies, failures
and cancellation reject. The 30-second total timer destroys the owned connection;
a late CLEAN cannot revive a settled attempt. This is protocol/lifecycle evidence,
not malware-detection efficacy qualification.

## Bytes, storage and publication

Attachment intake permits one file, no fields and bounded parts/headers, with a
10 MiB file ceiling. CSV uses the same bounded single-file intake with 5 MiB;
its existing import logic remains, and source bytes are never stored or served.
Unapproved avatar/release entry paths reject all requests before intake (their
prior 5/50 MiB ceilings confer no enablement).

Storage receives the accepted Buffer rather than a pathname. Local keys are
server-generated, strict and never repaired with basename. Reads verify the
root and an opened no-follow/nonblocking regular-file descriptor, reject links
and special files, capture at most 10 MiB, and verify descriptor state before
release. Local writes use exclusive creation and private permissions. S3 and
Cloudinary writes use the same byte boundary, scoped keys, bounded requests and
safe failures. Their remote attachment downloads remain explicitly unavailable.

Private bytes may precede the metadata transaction; no ordinary reader receives
an attachment capability until metadata and history commit. Failure/cancellation
attempts scoped reclamation. Cleanup failure emits a fixed code/operation and
hashed object reference; residual bytes remain inaccessible and require scoped
operator recovery. Deletion commits metadata/history before reclamation and
records cleanup failure separately. There is no sweeper, orphan-retention system,
scan-state migration or historical private-file migration.

## Delivery and serialization

Authorized local download captures bytes once, validates/scans that snapshot,
then repeats current target authority and object-identity checks before any
headers or bytes. It streams the accepted snapshot without pathname reopening,
with validated MIME, safe attachment disposition, nosniff, private/no-store caching
and cancellation disposal. Already released bytes cannot be recalled.

Public DTOs and the existing D2 model/transport safeguards allowlist scalar
metadata. They omit physical paths, provider keys, signed/capability URLs and raw
relations. Historical metadata does not prove clean content. Anonymous `/uploads`
serving stays disabled. No new signed-link authority is introduced.

## Verification and limits

The acceptance report binds the executable, full gate inputs, retained test
identities, real PostgreSQL 17/pgvector and Redis fixtures, filesystem storage,
controlled scanner transport, private S3-compatible SDK fixture and independent
review. The S3 emulator checks byte transfer/admission/compensation, not production
S3 conditional writes, complete SigV4, bucket/CDN controls or vendor behavior.
Cloudinary and production malware efficacy remain unqualified. Database catalogs
and the official E1/C2 migration history stay unchanged.

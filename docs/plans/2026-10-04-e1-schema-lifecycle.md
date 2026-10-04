# E1.2/E1.3 pre-deployment schema design and migration disposition

Accepted E1.1: `115e38aeb43078434bad4581d35b4ada675c1c4f`.
Phase A verdict recorded before implementation: **SAFE TO CONTINUE TO E1.2**.
D-18: no past/current users, no authoritative applied migration estate. These
14 files are unapplied development history, preserved by Git, not supported
upgrade inputs. Fixture established before schema editing: owned PostgreSQL
17.11, pgvector 0.8.7 available, synthetic role/database, tmpfs, loopback port.

| Existing migration | Intended behavior/object | Current validity | Final disposition | Reason |
|---|---|---|---|---|
| 1735235000000 AddSearchVector | Issue FTS vector, GIN, trigger | No issues predecessor; duplicate snake/camel names across callers | Fresh baseline | One physical `searchVector` matching entity and semantic SQL; align global search caller |
| 1735236000000 AddLexorank | Rank column/default/indexes, order conversion | No issues predecessor; fresh data needs no conversion | Fresh baseline; obsolete conversion removed | Current entity rank/default + project/rank index, no historical data rewrite |
| 1735400000000 CreateDynamicRBAC | Permissions, roles, junction, project role FK and seeds | No core tables; definitions drift from current entities | Fresh baseline; obsolete seeds/conversion removed | Current entities define schema; existing RbacSeederService owns current standard-role catalog |
| 1735500000000 EnablePgvector | Extension, issue embedding_vector, IVFFlat | Ignores extension failure, assumes array/type dimension | Fresh baseline; obsolete IVFFlat removed | Current issue worker/semantic SQL explicitly uses vector(1536); retain that DB-only column and later HNSW, fail on extension error |
| 1735500100000 EnableRowLevelSecurity | Tenant policies | UUID=text comparison invalid; missing tenant fields and permissive bypass | Deferred owner C2 | Install no invalid policies; no fabricated columns or RLS certification |
| 1765475063713 AddIssueEmbeddings | Issue HNSW vector index | Depends on broken chain; permissive existence checks | Fresh baseline | Current retained issue vector query path justifies HNSW; this does not align document retrieval |
| 1765475712690 AddRagSchema | Documents/segments, SAML organization FK | Destructive TRUNCATE; commented segment conversion; asymmetric down | Fresh baseline; obsolete transformations removed; vector alignment deferred P5-03 | Current document entities, array segment embeddings; no destructive replay |
| 1765476000000 ChangeReporterCascade | Nullable reporter / SET NULL | Heuristic FK lookup may miss hashed FK and add duplicate | Fresh baseline | Current Issue metadata already expresses correct nullable SET NULL |
| 1765476100000 AddMissingIndexes | Org slug/stripe and user tenant indexes | Depends on core schema; slug is nullable and has no entity index | Fresh baseline | Retain slug lookup, stripe partial and user organization indexes |
| 1765476200000 AddProjectSoftDelete | Project deletion fields/indexes | Core predecessor absent; overlaps entities | Fresh baseline | Current Project metadata already includes fields/indexes |
| 1765476300000 RemoveProjectCascades | 14 protective project FKs | Broad caught DDL errors hide partial failure | Fresh baseline | Explicit 14-table allowlist supported by purge child-first SQL; other project FKs keep entity behavior |
| 1765476400000 AddCommentIssueCreatedIndex | Comment keyset index | Already current entity index; no predecessor | Fresh baseline | Keep one entity-defined index |
| 1765476500000 AddAttachmentTargetIndexes | Sprint/release/comment lookup indexes | Already current entity indexes; no predecessor | Fresh baseline | Keep entity-defined indexes once |
| 1765476600000 AddNotificationFeedIndexes | Feed and partial snooze index | Feed is entity-defined; snooze is DB-only | Fresh baseline | Entity feed index + explicit partial snooze index used by sweep |

## Architecture

One frozen SQL baseline, not runtime entity-driven DDL. Generate a candidate SQL
inventory from installed TypeORM's metadata using `schemaBuilder.log()` against
an empty owned fixture, with extension auto-install disabled; inspect and reconcile
it, then execute only the official migration CLI against a brand-new database.
Never call synchronize. Build extensions/enums/tables, then indexes/FKs and retained
DB-only objects. Combine the compatible `user_security_settings` projections in
one CREATE TABLE, including both session and notification defaults.

Keep existing Issue `searchVector` property/physical column; change only the stale
global-search raw SQL name. A BEFORE INSERT/UPDATE trigger maintains the weighted
English vector. Issue `embedding_vector vector(1536)` is existing executable SQL
contract, not a new dimension decision. Document segments stay double precision[].
P5-03 owns final document vector/index/retrieval and publication alignment.

The 14 projectId FKs made RESTRICT are issues, boards, sprints, project_members,
webhooks, labels, components, attachments, custom_field_definitions,
resource_allocations, resource_forecasts, documents, work_logs, onboarding_progress.
The public project command contract requires soft deletion and the purge processor
explicitly deletes these children first. Current command implementation calls hard
remove contrary to that contract: record later-owner debt; do not repair it in E1.
Do not apply RESTRICT to the remaining project relations.

Set `installExtensions:false` and `migrationsTransactionMode:'all'` explicitly in
shared configuration. Extension creation belongs to the baseline, not API/worker
startup. All baseline DDL is transactional; there is no concurrent-index DDL.
Baseline down refuses reversal before DDL/data changes. It is intentionally not a
safe destructive teardown. Recovery is transaction rollback on failed installation,
then correction/rerun; for applied databases use forward repair or tested dump/
restore into a new database. No supported pre-baseline legacy schema is invented.

## Verification

Catalog parity compares identities, columns/types/defaults/nullability, PK/FK/unique/
index objects against metadata, combining projections and enumerating intentional
DB-only differences. Inspect functions/triggers/extensions and RLS absence. Test
insert/update search trigger and each protective FK against real PostgreSQL.
Record a deterministic full catalog inventory/fingerprint. Seed representative linked
synthetic rows, record IDs/counts/relationships, then prove repeated migration no-op
preserves schema, ledger and data. Rehearse a failing disposable migration through
the official CLI, inspect zero false ledger/rolled-back DDL, correct/rerun and compare
clean schema. Exercise fail-closed revert and dump/restore. Run migrated E1 checks,
A3 tenant INT and whole-App E2E only with available required dependencies; report
later-owner failures without consuming them. Preserve failed runs and exact gate
outputs. P0-E1 remains DONE/BLOCKED pending a separate final independent review.

Identical Column(unique) and one-to-one REL unique definitions are folded into
one physical constraint per ordered column set. PostgreSQL also deduplicates
these inline definitions; the retained first name and exact key are certified.
This affects organization_settings, user_security_settings, user_preferences,
two_factor_auth and project_security_policies; it does not remove their uniqueness guarantees.

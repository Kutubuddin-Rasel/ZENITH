# P0-C3 — Definition of Ready and bounded implementation design

Accepted base: `d1e5af0adcc92a7681b1ba77cc4333384aa622b4`. Neutral branch: `p0-c3-target-authorization`.
The original pre-edit freeze is [READY_MANIFEST.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/READY_MANIFEST.json),
with [READY_DESIGN.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/READY_DESIGN.md) and numbered pre-edit addenda retained
in the same evidence directory. This repository document is their final linked
record, not a claim that it was committed before implementation.

The four authoritative documents, actual AppModule wiring, JWT/API-key identity,
C1 required-audit contract and C2 acceptance were inspected before edits. The
initial checkout was clean and main/origin/main synchronized at the accepted C2
commit. Baseline UNIT repeated with the accepted dependency artifact: 135/894.
The stale workspace dependency directory was preserved; no dependency changed.

D-03 owner approval: **both GET and PATCH use actual current membership plus
persisted projects:settings**. ProjectLead has the seeded grant; custom roles need
it explicitly. Other canonical roles, non-members, revoked/inactive actors and
foreign organizations deny. No administrator-label override. The exact human
reply is retained in [D03_OWNER_APPROVAL.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/D03_OWNER_APPROVAL.json).
D-04 is unresolved, so authorized compliance is501 unavailable. D-19's bounded
same-tenant Session admin authority is reused; no SYSTEM/emergency/global grant.

The actual baseline registry has 492 handlers; the declaration scan has 494,
including two unregistered CLI handlers. The final actual registry also has 492,
304 with permission metadata, and320 registered explicit contracts (322 declared
contracts). Final inventory is [FINAL_REGISTERED_ROUTE_MATRIX_R20.json](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/FINAL_REGISTERED_ROUTE_MATRIX_R20.json).
Every entry records the action, typed parameter source, ownership source, current
guard, controller calls and linked service evidence. Inventory is not an executed
492-endpoint combination test.

One shared authority service resolves 25 project-owned target kinds plus template
owner/public authority using current PG rows through the non-owner RLS connection.
Every request checks current active actor, real project membership and current
role hierarchy/grants. Supplied parent/child/action/bulk IDs must agree. Closed
mutable-field projection prevents a later DTO from replacing the authorized row.
Current authority is checked in the affected non-HTTP entry points as well.
Redis snapshots are strictly acknowledged and cannot replace current PG grants or
policy. No new dependency, schema, default grant, global RBAC framework or C2 review.

Pre-edit addenda cover constructor fixtures, report/export callers, atomic fresh
project creation and real invitation acceptance, C1 Invite varchar ownership
comparison, real independent-process barriers, closed DTO fields, retained C1
fixtures, status/transition direct callers and template-bootstrap containment,
shallow release-detail persistence and optional notification error reporting.
All 146 backend changes are in the original freeze or these addenda. There are no
undeclared edits. The exact addenda and before-edit hashes remain in the evidence
index. No security provider is substituted in real AppModule gates.

Deliberate containment: unapproved organization-role writes, global/system
analytics, placeholder automation effects and unapproved route scopes. Template
project creation is501 before writes until seeding shares one transaction. Board
PATCH columns are403; typed column commands remain available. Unseeded feature
grants deny; production defaults/provisioning require an owner contract. Current
project-policy guard is unmounted, so universal policy enforcement is not claimed.
C4 recipients/delivery reliability remain open; optional postcommit failure logs
are not durable required audit. Ordinary in-flight authority is not retroactively
cancelled by a later revocation; fresh post-commit requests must deny.

Required gates: official Q, full UNIT, migrated PG17/RLS+Redis INT, actual affected
E2E, SEC and real CONC; whole-app D1/D2 characterization remains separate. MIG is
not required because migrations are unchanged. One genuinely fresh independent
review follows author gates; no self-certification, push, merge, deploy or C4.

Fresh-review corrections were frozen in addenda12–15: supplied-field atomic policy
upsert (F1); actual-project analytics admission (F2); persisted issue suggestion
and transaction-bound GitHub mapping admission, with aggregate visibility contained;
and assertion/CSRF/dependency fixture repairs. No C4 cache/search/RAG implementation.
The real general-cache constructor failure is recorded as C4 debt; security caches
remain strict. Five real overlap groups pass. The same fresh reviewer accepted exact corrected executable eff5dfe after real
INT 215/215, affected E2E 116/116 and independent F1/F2 probes; its initial rejection
is retained. Verdict: SAFE TO ACCEPT AS P0-C3 DONE/BLOCKED. [C3_INDEPENDENT_FOCUSED_RECHECK_R2.md](/Users/kutubuddin/.codex/visualizations/2026/10/04/01a10812-d7e9-7ab1-a817-76c62ec9be18/zenith-continuation/c3/C3_INDEPENDENT_FOCUSED_RECHECK_R2.md)

## Exact changed backend paths

| Path | Owning scope |
|---|---|
| `backend/src/ai/controllers/suggestions.controller.ts` | C3-ADJACENT-TARGET-ADMISSION |
| `backend/src/ai/services/prediction-analytics.service.ts` | C3-ADJACENT-TARGET-ADMISSION |
| `backend/src/ai/services/suggestions.service.ts` | C3-ADJACENT-TARGET-ADMISSION |
| `backend/src/analytics/analytics.controller.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/analytics/services/cycle-time-query.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/analytics/services/cycle-time-query.service.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/analytics/services/historical-metrics-query.service.spec.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/analytics/services/historical-metrics-query.service.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/analytics/services/sprint-risk-query.service.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/analytics/services/stalled-issues-query.service.spec.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/analytics/services/stalled-issues-query.service.ts` | C3-F2-ANALYTICS-ADMISSION |
| `backend/src/attachments/services/attachment-command.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/attachments/services/attachment-command.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/attachments/services/attachment-query.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/attachments/services/attachment-query.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/attachments/services/attachment-target.registry.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/audit/adapters/postgres-required-audit.adapter.ts` | C3-D19-BOUNDARY |
| `backend/src/audit/interfaces/required-audit.port.ts` | C3-D19-BOUNDARY |
| `backend/src/auth/guards/project-role.guard.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/auth/guards/project-security-policy.guard.ts` | C3-POLICY |
| `backend/src/backlog/services/__tests__/backlog-ordering.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/backlog/services/__tests__/backlog-query.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/backlog/services/backlog-ordering.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/backlog/services/backlog-query.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/boards/__tests__/gateways.module.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/__tests__/board-column-command.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/__tests__/board-command.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/__tests__/board-ordering.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/__tests__/board-query.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/board-column-command.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/board-command.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/board-ordering.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/boards/services/board-query.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/comments/services/comment-command.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/comments/services/comment-command.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/comments/services/comment-query.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/comments/services/comment-query.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/core/auth/auth-core.module.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/core/auth/authorization/authorization-target.ts` | C3-TARGET-RESOLUTION |
| `backend/src/core/auth/authorization/permission-routes.ts` | C3-TARGET-RESOLUTION |
| `backend/src/core/auth/authorization/target-authorization.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/core/auth/authorization/target-authorization.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/core/auth/guards/permissions.guard.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/core/auth/guards/project-role.guard.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/core/tenant/repository/tenant-ownership.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/custom-fields/custom-fields.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/database/authorization/postgres-authorization-target.adapter.ts` | C3-TARGET-RESOLUTION |
| `backend/src/database/database.module.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/database/repositories/project-security-policy.repository.ts` | C3-F1-ATOMIC-POLICY |
| `backend/src/database/repositories/project.repository.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/database/repositories/typeorm/typeorm-project-security-policy.repository.ts` | C3-F1-ATOMIC-POLICY |
| `backend/src/database/repositories/typeorm/typeorm-project.repository.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/integrations/controllers/integration.controller.ts` | C3-ADJACENT-TARGET-ADMISSION |
| `backend/src/integrations/services/github-integration.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/integrations/services/github-integration.service.ts` | C3-ADJACENT-TARGET-ADMISSION |
| `backend/src/invites/repositories/abstract/invite.repository.abstract.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/invites/repositories/postgres/postgres-invite.repository.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/invites/services/invite-command.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/issues/services/__tests__/issue-command.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/__tests__/issue-link.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/__tests__/issue-query.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/__tests__/issue-transition.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/issue-authz.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/issue-command.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/issue-import.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/issue-link.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/issue-query.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/issue-transition.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/worklog-command.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/services/worklog-query.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/issues/timer.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/membership/interfaces/membership.interfaces.ts` | C3-REVOCATION |
| `backend/src/membership/project-members/project-members.controller.ts` | C3-REVOCATION |
| `backend/src/membership/services/project-member-command.service.ts` | C3-REVOCATION |
| `backend/src/membership/services/project-member-query.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/projects/interfaces/projects.interfaces.ts` | C3-F1-ATOMIC-POLICY |
| `backend/src/projects/project-security-policy.controller.ts` | C3-POLICY |
| `backend/src/projects/services/__tests__/project-command.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/projects/services/__tests__/project-query.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/projects/services/__tests__/project-security-policy-command.service.spec.ts` | C3-POLICY |
| `backend/src/projects/services/__tests__/project-security-policy-query.service.spec.ts` | C3-POLICY |
| `backend/src/projects/services/project-command.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/projects/services/project-query.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/projects/services/project-security-policy-command.service.ts` | C3-POLICY |
| `backend/src/projects/services/project-security-policy-query.service.ts` | C3-POLICY |
| `backend/src/rbac/cache/redis-permission-cache.store.ts` | C3-REVOCATION |
| `backend/src/rbac/services/permission-policy.service.ts` | C3-REVOCATION |
| `backend/src/rbac/services/role-command.service.ts` | C3-REVOCATION |
| `backend/src/rbac/services/role-hierarchy-resolver.service.ts` | C3-REVOCATION |
| `backend/src/releases/repositories/postgres/postgres-release.repository.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/releases/services/release-command.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/releases/services/release-command.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/releases/services/release-deployment.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/releases/services/release-deployment.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/releases/services/release-query.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/releases/services/release-query.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/reports/services/report-export.service.spec.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/reports/services/report-export.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/reports/services/report-query.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/revisions/revisions.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/revisions/revisions.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/session/repositories/postgres/postgres-session-store.repository.ts` | C3-D19-BOUNDARY |
| `backend/src/session/services/session-lifecycle.service.spec.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/session/services/session-lifecycle.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/sprints/services/sprint-analytics.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-analytics.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-command.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-command.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-lifecycle.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-lifecycle.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-membership.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-membership.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-query.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-query.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-snapshot.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/sprints/services/sprint-snapshot.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/taxonomy/taxonomy.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/taxonomy/taxonomy.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/watchers/watchers.listener.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/watchers/watchers.service.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/watchers/watchers.service.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/src/webhooks/webhooks.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/workflows/controllers/automation-rules.controller.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/controllers/workflow-analytics.controller.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/controllers/workflow-designer.controller.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/controllers/workflow-templates.controller.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/controllers/workflows.controller.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/services/automation-rules.service.spec.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/services/automation-rules.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/services/workflow-analytics.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/services/workflow-engine.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/services/workflow-statuses.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/workflows/services/workflow-template.service.ts` | C3-TARGET-RESOLUTION |
| `backend/src/workflows/services/workflow-transitions.service.spec.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/src/workflows/services/workflow-transitions.service.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/test/e2e/target-authorization.e2e.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/test/e2e/tenant-context.e2e.spec.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/test/harness/target-authorization-process.cjs` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/test/harness/target-authorization.fixture.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/test/harness/tenant-persistence-boundaries.cjs` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/test/harness/unit-authorization.ts` | Bounded pre-edit addendum; target identity, current authority or retained fixture |
| `backend/test/integration/target-authorization.integration.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/test/integrations/github-integration.integration.spec.ts` | C3-CALLER-AND-EVIDENCE |
| `backend/test/jest-e2e.json` | C3-CALLER-AND-EVIDENCE |
| `backend/test/jest-integration.json` | C3-CALLER-AND-EVIDENCE |
| `backend/test/suites.json` | Bounded pre-edit addendum; target identity, current authority or retained fixture |

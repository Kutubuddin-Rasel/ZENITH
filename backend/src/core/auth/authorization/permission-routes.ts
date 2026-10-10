import { ForbiddenException } from '@nestjs/common';
import type {
  AuthorizationTarget,
  AuthorizationTargetKind,
} from './authorization-target';

export interface PermissionRouteContract {
  readonly permission: string;
  readonly mode:
    | 'targets'
    | 'contained'
    | 'self'
    | 'authenticated-only'
    | 'tenant-session'
    | 'template'
    | 'template-collection'
    | 'organization-create';
  readonly references: readonly {
    kind: AuthorizationTargetKind;
    source: 'params' | 'body' | 'query';
    key: string;
    optional?: boolean;
    many?: boolean;
    itemKey?: string;
  }[];
}

// Registered controller/handler identity determines parameter meaning.
export const PERMISSION_ROUTES: Readonly<
  Record<string, PermissionRouteContract>
> = {
  'SuggestionsController.getSuggestionsForIssue': {
    permission: 'issues:view',
    mode: 'targets',
    references: [{ kind: 'issue', source: 'params', key: 'issueId' }],
  },
  'SuggestionsController.acceptSuggestion': {
    permission: 'issues:update',
    mode: 'targets',
    references: [{ kind: 'suggestion', source: 'params', key: 'id' }],
  },
  'SuggestionsController.rejectSuggestion': {
    permission: 'issues:update',
    mode: 'targets',
    references: [{ kind: 'suggestion', source: 'params', key: 'id' }],
  },
  'SuggestionsController.getPendingSuggestions': {
    permission: 'issues:view',
    mode: 'contained',
    references: [],
  },
  'SuggestionsController.getAccuracyStats': {
    permission: 'issues:view',
    mode: 'contained',
    references: [],
  },
  'SuggestionsController.getShadowModeStats': {
    permission: 'issues:view',
    mode: 'contained',
    references: [],
  },
  'SuggestionsController.getOutliers': {
    permission: 'issues:view',
    mode: 'contained',
    references: [],
  },
  'SuggestionsController.getPendingReview': {
    permission: 'issues:view',
    mode: 'contained',
    references: [],
  },
  'IntegrationController.getProjectGitHubLink': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IntegrationController.linkProjectToGitHubRepository': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IntegrationController.unlinkProjectFromGitHubRepository': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AnalyticsController.getCycleTime': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AnalyticsController.getSprintRisk': {
    permission: 'projects:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'AnalyticsController.getStalledIssues': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AnalyticsController.getHistoricalMetrics': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AccessControlController.testAccess': {
    permission: 'access_control:test',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'AccessControlController.createRule': {
    permission: 'access_control:create',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.getAllRules': {
    permission: 'access_control:read',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.getActiveRules': {
    permission: 'access_control:read',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.getRule': {
    permission: 'access_control:read',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.updateRule': {
    permission: 'access_control:update',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.deleteRule': {
    permission: 'access_control:delete',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.getStats': {
    permission: 'access_control:read:stats',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.activateRule': {
    permission: 'access_control:update',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.deactivateRule': {
    permission: 'access_control:update',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.approveRule': {
    permission: 'access_control:approve',
    mode: 'contained',
    references: [],
  },
  'AccessControlController.createEmergencyAccess': {
    permission: 'access_control:emergency',
    mode: 'contained',
    references: [],
  },
  'AttachmentsController.uploadProject': {
    permission: 'attachments:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AttachmentsController.findAllProject': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AttachmentsController.getProjectAttachmentHistory': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AttachmentsController.removeProject': {
    permission: 'attachments:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'AttachmentsController.uploadIssue': {
    permission: 'attachments:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'AttachmentsController.findAllIssue': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'AttachmentsController.removeIssue': {
    permission: 'attachments:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'AttachmentsController.uploadRelease': {
    permission: 'attachments:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'AttachmentsController.findAllRelease': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'AttachmentsController.removeRelease': {
    permission: 'attachments:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'AttachmentsController.uploadSprint': {
    permission: 'attachments:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'AttachmentsController.findAllSprint': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'AttachmentsController.removeSprint': {
    permission: 'attachments:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
      { kind: 'attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'AttachmentsController.uploadComment': {
    permission: 'attachments:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'comment', source: 'params', key: 'commentId' },
    ],
  },
  'AttachmentsController.findAllComment': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'comment', source: 'params', key: 'commentId' },
    ],
  },
  'AttachmentsController.removeComment': {
    permission: 'attachments:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'comment', source: 'params', key: 'commentId' },
      { kind: 'attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'AttachmentsController.downloadAttachment': {
    permission: 'attachments:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'AuditController.getAuditLogs': {
    permission: 'audit:read',
    mode: 'contained',
    references: [],
  },
  'AuditController.getAuditStats': {
    permission: 'audit:read',
    mode: 'contained',
    references: [],
  },
  'AuditController.getEventTypes': {
    permission: 'audit:read',
    mode: 'authenticated-only',
    references: [],
  },
  'AuditController.getSecurityEvents': {
    permission: 'audit:read',
    mode: 'contained',
    references: [],
  },
  'AuditController.getUserActivity': {
    permission: 'audit:read',
    mode: 'contained',
    references: [],
  },
  'AuditController.getProjectActivity': {
    permission: 'audit:read',
    mode: 'contained',
    references: [],
  },
  'AuditController.cleanupExpiredLogs': {
    permission: 'audit:admin',
    mode: 'contained',
    references: [],
  },
  'AuditController.archiveOldLogs': {
    permission: 'audit:admin',
    mode: 'contained',
    references: [],
  },
  'AuditController.exportAuditLogs': {
    permission: 'audit:export',
    mode: 'contained',
    references: [],
  },
  'AuditController.streamExportAuditLogs': {
    permission: 'audit:export',
    mode: 'contained',
    references: [],
  },
  'BacklogController.getBacklog': {
    permission: 'backlog:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'BacklogController.move': {
    permission: 'backlog:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
      { kind: 'issue', source: 'body', key: 'afterIssueId', optional: true },
      { kind: 'issue', source: 'body', key: 'beforeIssueId', optional: true },
    ],
  },
  'BacklogController.reorder': {
    permission: 'backlog:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'body', key: 'issueIds', many: true },
    ],
  },
  'BoardsController.create': {
    permission: 'boards:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'BoardsController.findAll': {
    permission: 'boards:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'BoardsController.findOne': {
    permission: 'boards:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
    ],
  },
  'BoardsController.findOneSlim': {
    permission: 'boards:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
    ],
  },
  'BoardsController.update': {
    permission: 'boards:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
    ],
  },
  'BoardsController.remove': {
    permission: 'boards:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
    ],
  },
  'BoardsController.addColumn': {
    permission: 'columns:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
    ],
  },
  'BoardsController.updateColumn': {
    permission: 'columns:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
      { kind: 'column', source: 'params', key: 'columnId' },
    ],
  },
  'BoardsController.removeColumn': {
    permission: 'columns:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
      { kind: 'column', source: 'params', key: 'columnId' },
    ],
  },
  'BoardsController.moveIssue': {
    permission: 'boards:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
      { kind: 'status', source: 'body', key: 'statusId' },
    ],
  },
  'BoardsController.reorderIssues': {
    permission: 'boards:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
      { kind: 'column', source: 'body', key: 'columnId' },
      { kind: 'issue', source: 'body', key: 'orderedIssueIds', many: true },
    ],
  },
  'BoardsController.reorderColumns': {
    permission: 'columns:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'board', source: 'params', key: 'boardId' },
      { kind: 'column', source: 'body', key: 'orderedColumnIds', many: true },
    ],
  },
  'CommentsController.create': {
    permission: 'comments:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'CommentsController.findAll': {
    permission: 'comments:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'CommentsController.update': {
    permission: 'comments:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'comment', source: 'params', key: 'commentId' },
    ],
  },
  'CommentsController.remove': {
    permission: 'comments:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'comment', source: 'params', key: 'commentId' },
    ],
  },
  'CustomFieldsController.create': {
    permission: 'custom-fields:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'CustomFieldsController.findAll': {
    permission: 'custom-fields:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'CustomFieldsController.findOne': {
    permission: 'custom-fields:view',
    mode: 'targets',
    references: [{ kind: 'definition', source: 'params', key: 'id' }],
  },
  'CustomFieldsController.update': {
    permission: 'custom-fields:update',
    mode: 'targets',
    references: [{ kind: 'definition', source: 'params', key: 'id' }],
  },
  'CustomFieldsController.remove': {
    permission: 'custom-fields:delete',
    mode: 'targets',
    references: [{ kind: 'definition', source: 'params', key: 'id' }],
  },
  'CustomFieldsController.getIssueValues': {
    permission: 'custom-fields:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'CustomFieldsController.updateIssueValues': {
    permission: 'custom-fields:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      {
        kind: 'definition',
        source: 'body',
        key: 'updates',
        many: true,
        itemKey: 'fieldId',
      },
    ],
  },
  'InvitesController.createInvite': {
    permission: 'invites:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'InvitesController.revokeInvite': {
    permission: 'invites:create',
    mode: 'targets',
    references: [{ kind: 'invite', source: 'params', key: 'id' }],
  },
  'InvitesController.resendInvite': {
    permission: 'invites:create',
    mode: 'targets',
    references: [{ kind: 'invite', source: 'params', key: 'id' }],
  },
  'InvitesController.bulkInvite': {
    permission: 'invites:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'ProjectInvitesController.getProjectInvites': {
    permission: 'invites:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IssuesController.create': {
    permission: 'issues:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'body', key: 'parentId', optional: true },
      { kind: 'sprint', source: 'body', key: 'sprintId', optional: true },
      { kind: 'status', source: 'body', key: 'statusId', optional: true },
    ],
  },
  'IssuesController.findAll': {
    permission: 'issues:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IssuesController.exportIssues': {
    permission: 'issues:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IssuesController.importIssues': {
    permission: 'issues:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IssuesController.findOne': {
    permission: 'issues:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
    ],
  },
  'IssuesController.updateStatus': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
    ],
  },
  'IssuesController.moveIssue': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
      { kind: 'sprint', source: 'body', key: 'targetSprintId', optional: true },
      { kind: 'status', source: 'body', key: 'targetStatusId', optional: true },
    ],
  },
  'IssuesController.update': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'issue', source: 'body', key: 'parentId', optional: true },
      { kind: 'sprint', source: 'body', key: 'sprintId', optional: true },
      { kind: 'status', source: 'body', key: 'statusId', optional: true },
    ],
  },
  'IssuesController.remove': {
    permission: 'issues:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'IssuesController.archive': {
    permission: 'issues:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
    ],
  },
  'IssuesController.unarchive': {
    permission: 'issues:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
    ],
  },
  'IssuesController.getLinks': {
    permission: 'issues:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
    ],
  },
  'IssuesController.addLink': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
      { kind: 'issue', source: 'body', key: 'targetIssueId' },
    ],
  },
  'IssuesController.removeLink': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
      { kind: 'issue-link', source: 'params', key: 'linkId' },
    ],
  },
  'IssuesController.updateLabels': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'id' },
    ],
  },
  'IssuesController.listWorkLogs': {
    permission: 'issues:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'IssuesController.addWorkLog': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'IssuesController.deleteWorkLog': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'worklog', source: 'params', key: 'workLogId' },
    ],
  },
  'IssuesController.updateWorkLog': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'worklog', source: 'params', key: 'workLogId' },
    ],
  },
  'IssuesExportController.exportIssues': {
    permission: 'issues:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'IssuesImportController.importIssues': {
    permission: 'issues:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'TimerController.start': {
    permission: 'issues:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'body', key: 'projectId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
    ],
  },
  'TimerController.stop': {
    permission: 'issues:update',
    mode: 'self',
    references: [],
  },
  'TimerController.status': {
    permission: 'issues:view',
    mode: 'self',
    references: [],
  },
  'ProjectMembersController.list': {
    permission: 'members:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ProjectMembersController.addExisting': {
    permission: 'members:add',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ProjectMembersController.remove': {
    permission: 'members:remove',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ProjectMembersController.updateRole': {
    permission: 'members:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'NotificationsController.list': {
    permission: 'notifications:view',
    mode: 'self',
    references: [],
  },
  'NotificationsController.listWithCursor': {
    permission: 'notifications:view',
    mode: 'self',
    references: [],
  },
  'NotificationsController.listAll': {
    permission: 'notifications:view',
    mode: 'self',
    references: [],
  },
  'NotificationsController.markRead': {
    permission: 'notifications:update',
    mode: 'self',
    references: [],
  },
  'NotificationsController.updateStatus': {
    permission: 'notifications:update',
    mode: 'self',
    references: [],
  },
  'NotificationsController.markAllRead': {
    permission: 'notifications:update',
    mode: 'self',
    references: [],
  },
  'NotificationsController.archiveAll': {
    permission: 'notifications:update',
    mode: 'self',
    references: [],
  },
  'NotificationsController.testNotification': {
    permission: 'notifications:create',
    mode: 'self',
    references: [],
  },
  'NotificationsController.debugNotifications': {
    permission: 'notifications:view',
    mode: 'self',
    references: [],
  },
  'NotificationsController.snooze': {
    permission: 'notifications:update',
    mode: 'self',
    references: [],
  },
  'NotificationsController.archive': {
    permission: 'notifications:update',
    mode: 'self',
    references: [],
  },
  'ProjectWizardController.processAIChat': {
    permission: 'projects:create',
    mode: 'organization-create',
    references: [],
  },
  'ProjectWizardController.getWizardQuestions': {
    permission: 'projects:create',
    mode: 'organization-create',
    references: [],
  },
  'ProjectWizardController.processWizardResponses': {
    permission: 'projects:create',
    mode: 'organization-create',
    references: [],
  },
  'ProjectWizardController.createProjectFromWizard': {
    permission: 'projects:create',
    mode: 'organization-create',
    references: [],
  },
  'ProjectWizardController.getTemplateRecommendations': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'ProjectWizardController.getTemplatesByCategory': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'ProjectWizardController.getTrendingTemplates': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'ProjectWizardController.getSimilarTemplates': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'ProjectSecurityPolicyController.getPolicy': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectSecurityPolicyController.updatePolicy': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectSecurityPolicyController.getCompliance': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.create': {
    permission: 'projects:create',
    mode: 'organization-create',
    references: [],
  },
  'ProjectsController.findOne': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.update': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.archive': {
    permission: 'projects:delete',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.remove': {
    permission: 'projects:delete',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.summary': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.activity': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.getInvites': {
    permission: 'invites:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.getStatuses': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.getAccessSettings': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ProjectsController.updateAccessSettings': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'id' }],
  },
  'ReleasesController.create': {
    permission: 'releases:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReleasesController.findAll': {
    permission: 'releases:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReleasesController.findOne': {
    permission: 'releases:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.update': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.remove': {
    permission: 'releases:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.archive': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.getIssues': {
    permission: 'releases:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.assignIssue': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
    ],
  },
  'ReleasesController.unassignIssuePost': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
    ],
  },
  'ReleasesController.unassignIssue': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
    ],
  },
  'ReleasesController.getAttachments': {
    permission: 'releases:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.uploadAttachment': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.deleteAttachment': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'release-attachment', source: 'params', key: 'attachmentId' },
    ],
  },
  'ReleasesController.generateNotes': {
    permission: 'releases:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.generateAndSaveNotes': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.suggestVersion': {
    permission: 'releases:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReleasesController.suggestVersionWithBump': {
    permission: 'releases:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReleasesController.getGitInfo': {
    permission: 'releases:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.linkGit': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReleasesController.triggerDeploy': {
    permission: 'releases:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'deployment-webhook', source: 'body', key: 'webhookId' },
    ],
  },
  'ReleasesController.compareReleases': {
    permission: 'releases:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
      { kind: 'release', source: 'params', key: 'otherReleaseId' },
    ],
  },
  'ReleasesController.createRollback': {
    permission: 'releases:create',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'release', source: 'params', key: 'releaseId' },
    ],
  },
  'ReportsController.getVelocity': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReportsController.getBurndown': {
    permission: 'projects:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'query', key: 'sprintId', optional: true },
    ],
  },
  'ReportsController.getCumulativeFlow': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReportsController.getEpicProgress': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReportsController.getIssueBreakdown': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ReportsController.exportReport': {
    permission: 'projects:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'query', key: 'sprintId', optional: true },
    ],
  },
  'CapacityPlanningController.getUserCapacity': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'CapacityPlanningController.getTeamCapacity': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'CapacityPlanningController.getCapacityUtilization': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'CapacityPlanningController.getCapacityBottlenecks': {
    permission: 'resources:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'CapacityPlanningController.generateCapacityReport': {
    permission: 'resources:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'CapacityPlanningController.getCapacityDashboard': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAllocationController.optimizeResourceAllocation': {
    permission: 'resources:manage',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ResourceAllocationController.getResourceSuggestions': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAllocationController.getResourceConflicts': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAllocationController.balanceWorkload': {
    permission: 'resources:manage',
    mode: 'contained',
    references: [],
  },
  'ResourceAllocationController.estimateResourceCost': {
    permission: 'resources:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'ResourceAllocationController.getAllocationDashboard': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAllocationController.resolveConflict': {
    permission: 'resources:manage',
    mode: 'contained',
    references: [],
  },
  'ResourceAnalyticsController.getResourceForecast': {
    permission: 'resources:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ResourceAnalyticsController.getSkillGaps': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAnalyticsController.calculateResourceROI': {
    permission: 'resources:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'ResourceAnalyticsController.getBurnoutRisk': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAnalyticsController.getResourceInsights': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAnalyticsController.getAnalyticsDashboard': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAnalyticsController.getResourceTrends': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'ResourceAnalyticsController.predictResourceDemand': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.findSkillMatches': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.getSkillRecommendations': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.getSkillAnalysis': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.getTeamSkillMatrix': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.getSkillDashboard': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.getAvailableSkills': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.addUserSkill': {
    permission: 'resources:manage',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.updateUserSkill': {
    permission: 'resources:manage',
    mode: 'contained',
    references: [],
  },
  'SkillMatchingController.getSkillTrends': {
    permission: 'resources:view',
    mode: 'contained',
    references: [],
  },
  'RevisionsController.getRevisions': {
    permission: 'revisions:view',
    mode: 'targets',
    references: [
      { kind: 'revision-parent', source: 'params', key: 'entityId' },
    ],
  },
  'RevisionsController.getHistory': {
    permission: 'revisions:view',
    mode: 'targets',
    references: [
      { kind: 'revision-parent', source: 'params', key: 'entityId' },
    ],
  },
  'RevisionsController.compare': {
    permission: 'revisions:view',
    mode: 'targets',
    references: [
      { kind: 'revision-parent', source: 'params', key: 'entityId' },
      { kind: 'revision', source: 'params', key: 'revisionA' },
      { kind: 'revision', source: 'params', key: 'revisionB' },
    ],
  },
  'RevisionsController.getRevision': {
    permission: 'revisions:view',
    mode: 'targets',
    references: [
      { kind: 'revision-parent', source: 'params', key: 'entityId' },
      { kind: 'revision', source: 'params', key: 'revisionId' },
    ],
  },
  'RevisionsController.rollback': {
    permission: 'revisions:update',
    mode: 'targets',
    references: [
      { kind: 'revision-parent', source: 'params', key: 'entityId' },
      { kind: 'revision', source: 'params', key: 'revisionId' },
    ],
  },
  'SatisfactionController.trackMetric': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.submitSurvey': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.getMetrics': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.getSurveys': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.getAverageScore': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.getOverallSatisfaction': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.getNps': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'SatisfactionController.getAdminOverview': {
    permission: 'satisfaction:admin',
    mode: 'contained',
    references: [],
  },
  'SessionController.createSession': {
    permission: 'session:create',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.getMySessions': {
    permission: 'session:read',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.getAllSessions': {
    permission: 'session:read:all',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.getSessionStats': {
    permission: 'session:read:stats',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.terminateSession': {
    permission: 'session:terminate',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.terminateAllMySessions': {
    permission: 'session:terminate:own',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.lockSession': {
    permission: 'session:lock',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.cleanupExpiredSessions': {
    permission: 'session:cleanup',
    mode: 'tenant-session',
    references: [],
  },
  'SessionController.refreshSession': {
    permission: 'session:refresh',
    mode: 'tenant-session',
    references: [],
  },
  'SprintsController.create': {
    permission: 'sprints:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'SprintsController.findAll': {
    permission: 'sprints:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'SprintsController.findOne': {
    permission: 'sprints:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'SprintsController.update': {
    permission: 'sprints:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'SprintsController.archive': {
    permission: 'sprints:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
      { kind: 'sprint', source: 'query', key: 'nextSprintId', optional: true },
    ],
  },
  'SprintsController.remove': {
    permission: 'sprints:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'SprintsController.addIssue': {
    permission: 'sprints:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
    ],
  },
  'SprintsController.removeIssue': {
    permission: 'sprints:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
      { kind: 'issue', source: 'body', key: 'issueId' },
    ],
  },
  'SprintsController.getSprintIssues': {
    permission: 'sprints:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'SprintsController.startSprint': {
    permission: 'sprints:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'SprintsController.getBurndown': {
    permission: 'sprints:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'SprintsController.getVelocity': {
    permission: 'sprints:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'SprintsController.getBurnup': {
    permission: 'sprints:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'sprint', source: 'params', key: 'sprintId' },
    ],
  },
  'TaxonomyController.createLabel': {
    permission: 'labels:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'TaxonomyController.listLabels': {
    permission: 'labels:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'TaxonomyController.updateLabel': {
    permission: 'labels:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'label', source: 'params', key: 'labelId' },
    ],
  },
  'TaxonomyController.removeLabel': {
    permission: 'labels:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'label', source: 'params', key: 'labelId' },
    ],
  },
  'TaxonomyController.assignLabel': {
    permission: 'labels:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'label', source: 'body', key: 'labelId' },
    ],
  },
  'TaxonomyController.unassignLabel': {
    permission: 'labels:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'label', source: 'body', key: 'labelId' },
    ],
  },
  'TaxonomyController.createComponent': {
    permission: 'components:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'TaxonomyController.listComponents': {
    permission: 'components:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'TaxonomyController.updateComponent': {
    permission: 'components:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'component', source: 'params', key: 'componentId' },
    ],
  },
  'TaxonomyController.removeComponent': {
    permission: 'components:delete',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'component', source: 'params', key: 'componentId' },
    ],
  },
  'TaxonomyController.assignComponent': {
    permission: 'components:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'component', source: 'body', key: 'componentId' },
    ],
  },
  'TaxonomyController.unassignComponent': {
    permission: 'components:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
      { kind: 'component', source: 'body', key: 'componentId' },
    ],
  },
  'SmartDefaultsController.getIssueDefaults': {
    permission: 'issues:create',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'SmartDefaultsController.getProjectDefaults': {
    permission: 'projects:create',
    mode: 'organization-create',
    references: [],
  },
  'SmartDefaultsController.learnFromBehavior': {
    permission: 'projects:view',
    mode: 'self',
    references: [],
  },
  'SmartDefaultsController.getUserBehaviorPattern': {
    permission: 'projects:view',
    mode: 'self',
    references: [],
  },
  'WatchersController.toggleProjectWatch': {
    permission: 'watchers:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'WatchersController.batchToggleIssueWatchers': {
    permission: 'watchers:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'body', key: 'issueIds', many: true },
    ],
  },
  'WatchersController.listProjectWatchers': {
    permission: 'watchers:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'WatchersController.toggleIssueWatch': {
    permission: 'watchers:update',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'WatchersController.listIssueWatchers': {
    permission: 'watchers:view',
    mode: 'targets',
    references: [
      { kind: 'project', source: 'params', key: 'projectId' },
      { kind: 'issue', source: 'params', key: 'issueId' },
    ],
  },
  'WebhooksController.create': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'WebhooksController.findAll': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'AutomationRulesController.createRule': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'AutomationRulesController.getRules': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'query', key: 'projectId' }],
  },
  'AutomationRulesController.getRule': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.updateRule': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.deleteRule': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.toggleRule': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.executeRule': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.testRule': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.getRuleAnalytics': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'id' }],
  },
  'AutomationRulesController.getCategories': {
    permission: 'projects:view',
    mode: 'authenticated-only',
    references: [],
  },
  'AutomationRulesController.getTriggerTypes': {
    permission: 'projects:view',
    mode: 'authenticated-only',
    references: [],
  },
  'AutomationRulesController.getActionTypes': {
    permission: 'projects:view',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowAnalyticsController.getWorkflowPerformanceMetrics': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'workflowId' }],
  },
  'WorkflowAnalyticsController.getAutomationRuleMetrics': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'rule', source: 'params', key: 'ruleId' }],
  },
  'WorkflowAnalyticsController.getProjectWorkflowAnalytics': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'WorkflowAnalyticsController.getSystemAnalytics': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'WorkflowAnalyticsController.getWorkflowExecutionHistory': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'workflowId' }],
  },
  'WorkflowAnalyticsController.getPerformanceAlerts': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'WorkflowAnalyticsController.generatePerformanceReport': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'WorkflowDesignerController.getNodeTypes': {
    permission: 'projects:view',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowDesignerController.getNodeType': {
    permission: 'projects:view',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowDesignerController.validateWorkflow': {
    permission: 'projects:update',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowDesignerController.simulateWorkflow': {
    permission: 'projects:update',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowDesignerController.generateWorkflowCode': {
    permission: 'projects:update',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowTemplatesController.createTemplate': {
    permission: 'projects:update',
    mode: 'template-collection',
    references: [],
  },
  'WorkflowTemplatesController.getTemplates': {
    permission: 'projects:view',
    mode: 'template-collection',
    references: [],
  },
  'WorkflowTemplatesController.getSystemTemplates': {
    permission: 'projects:view',
    mode: 'authenticated-only',
    references: [],
  },
  'WorkflowTemplatesController.getPopularTemplates': {
    permission: 'projects:view',
    mode: 'template-collection',
    references: [],
  },
  'WorkflowTemplatesController.getFeaturedTemplates': {
    permission: 'projects:view',
    mode: 'template-collection',
    references: [],
  },
  'WorkflowTemplatesController.getCategories': {
    permission: 'projects:view',
    mode: 'template-collection',
    references: [],
  },
  'WorkflowTemplatesController.getTemplate': {
    permission: 'projects:view',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.updateTemplate': {
    permission: 'projects:update',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.publishTemplate': {
    permission: 'projects:update',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.archiveTemplate': {
    permission: 'projects:update',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.deleteTemplate': {
    permission: 'projects:update',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.duplicateTemplate': {
    permission: 'projects:update',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.createWorkflowFromTemplate': {
    permission: 'projects:update',
    mode: 'template',
    references: [
      { kind: 'template', source: 'params', key: 'id' },
      { kind: 'project', source: 'body', key: 'projectId' },
    ],
  },
  'WorkflowTemplatesController.addTemplateReview': {
    permission: 'projects:view',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowTemplatesController.getTemplateAnalytics': {
    permission: 'projects:view',
    mode: 'template',
    references: [{ kind: 'template', source: 'params', key: 'id' }],
  },
  'WorkflowsController.createWorkflow': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'project', source: 'body', key: 'projectId' }],
  },
  'WorkflowsController.getWorkflows': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'query', key: 'projectId' }],
  },
  'WorkflowsController.getWorkflow': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.updateWorkflow': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.deleteWorkflow': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.executeWorkflow': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.getWorkflowExecutions': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.getExecution': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'execution', source: 'params', key: 'executionId' }],
  },
  'WorkflowsController.cancelExecution': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'execution', source: 'params', key: 'executionId' }],
  },
  'WorkflowsController.retryExecution': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'execution', source: 'params', key: 'executionId' }],
  },
  'WorkflowsController.testWorkflow': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.validateWorkflow': {
    permission: 'projects:update',
    mode: 'targets',
    references: [{ kind: 'workflow', source: 'params', key: 'id' }],
  },
  'WorkflowsController.getCategories': {
    permission: 'projects:view',
    mode: 'contained',
    references: [],
  },
  'WebhooksController.findOne': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'webhook', source: 'params', key: 'id' }],
  },
  'WebhooksController.update': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'webhook', source: 'params', key: 'id' }],
  },
  'WebhooksController.remove': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'webhook', source: 'params', key: 'id' }],
  },
  'WebhooksController.test': {
    permission: 'projects:settings',
    mode: 'targets',
    references: [{ kind: 'webhook', source: 'params', key: 'id' }],
  },
  'WebhooksController.getLogs': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'webhook', source: 'params', key: 'id' }],
  },
  'ProjectChatController.askProject': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ProjectChatController.getSuggestions': {
    permission: 'projects:view',
    mode: 'targets',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
  'ProjectChatController.clearConversation': {
    permission: 'projects:view',
    mode: 'contained',
    references: [{ kind: 'project', source: 'params', key: 'projectId' }],
  },
};

export interface AuthorizationRequest {
  user?: { userId?: string };
  params?: Record<string, unknown>;
  body?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

export function routeTargets(
  contract: PermissionRouteContract,
  request: AuthorizationRequest,
): AuthorizationTarget[] {
  const targets: AuthorizationTarget[] = [];
  for (const ref of contract.references) {
    const raw = request[ref.source]?.[ref.key];
    if (ref.optional && (raw === undefined || raw === null)) continue;
    if (ref.many && !Array.isArray(raw))
      throw new ForbiddenException('Target list is required');
    const values: unknown[] = ref.many ? (raw as unknown[]) : [raw];
    for (const item of values) {
      const id: unknown =
        ref.itemKey && item && typeof item === 'object'
          ? (item as Record<string, unknown>)[ref.itemKey]
          : item;
      if (typeof id !== 'string')
        throw new ForbiddenException('Target identity is required');
      const entityType =
        ref.kind === 'revision-parent' ? request.params?.entityType : undefined;
      if (entityType !== undefined && typeof entityType !== 'string')
        throw new ForbiddenException('Invalid target type');
      targets.push({
        kind: ref.kind,
        id,
        ...(typeof entityType === 'string' ? { entityType } : {}),
      });
    }
  }
  if (contract.mode === 'targets') {
    for (const source of [request.body, request.query]) {
      if (source?.projectId !== undefined && source.projectId !== null) {
        if (typeof source.projectId !== 'string')
          throw new ForbiddenException('Invalid claimed project');
        targets.push({ kind: 'project', id: source.projectId });
      }
    }
  }
  return targets;
}

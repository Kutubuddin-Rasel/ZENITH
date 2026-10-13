export type AuthorizationTargetKind =
  | 'project'
  | 'issue'
  | 'suggestion'
  | 'workflow'
  | 'rule'
  | 'execution'
  | 'board'
  | 'column'
  | 'status'
  | 'transition'
  | 'sprint'
  | 'release'
  | 'comment'
  | 'worklog'
  | 'attachment'
  | 'release-attachment'
  | 'issue-link'
  | 'label'
  | 'component'
  | 'definition'
  | 'invite'
  | 'webhook'
  | 'deployment-webhook'
  | 'revision'
  | 'revision-parent'
  | 'document'
  | 'document-segment'
  | 'template';

export interface AuthorizationTarget {
  readonly kind: AuthorizationTargetKind;
  readonly id: string;
  readonly entityType?: string;
  readonly requireActive?: boolean;
}

export interface ResolvedAuthorizationTarget {
  readonly projectId: string | null;
  readonly parents: readonly AuthorizationTarget[];
  readonly ownerId?: string;
  readonly isPublic?: boolean;
}

export interface CurrentAuthorizationActor {
  readonly id: string;
  readonly organizationId: string;
  readonly isSuperAdmin: boolean;
}

export interface CurrentProjectAuthority {
  readonly roleId: string;
  readonly roleName: string;
}

export interface CurrentInvitationAuthority {
  readonly projectId: string;
  readonly inviteeId: string | null;
  readonly inviterId: string;
  readonly role: string;
  readonly status: string;
  readonly expiresAt: Date | null;
}

export abstract class AuthorizationTargetReader {
  abstract projectIdsForActor(
    userId: string,
    organizationId: string,
  ): Promise<string[]>;
  abstract isWatching(
    userId: string,
    projectId: string,
    issueId?: string,
  ): Promise<boolean>;
  abstract actor(
    id: string,
    organizationId: string,
  ): Promise<CurrentAuthorizationActor | null>;
  abstract resolve(
    target: AuthorizationTarget,
    organizationId: string,
  ): Promise<ResolvedAuthorizationTarget | null>;
  abstract membership(
    projectId: string,
    userId: string,
    organizationId: string,
  ): Promise<CurrentProjectAuthority | null>;
  abstract invitation(
    id: string,
    organizationId: string,
  ): Promise<CurrentInvitationAuthority | null>;
}

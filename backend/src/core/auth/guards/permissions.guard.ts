import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TargetAuthorizationService } from '../authorization/target-authorization.service';
import {
  PERMISSION_ROUTES,
  routeTargets,
  type AuthorizationRequest,
} from '../authorization/permission-routes';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const declared = this.reflector.getAllAndOverride<string>(
      'require_permission',
      [context.getHandler(), context.getClass()],
    );
    const key = `${context.getClass().name}.${context.getHandler().name}`;
    const contract = PERMISSION_ROUTES[key];
    if (!contract) {
      if (declared)
        throw new ForbiddenException('Unclassified protected capability');
      return true;
    }
    if (
      declared &&
      (declared === 'projects:edit' ? 'projects:update' : declared) !==
        contract.permission
    ) {
      throw new ForbiddenException('Permission contract mismatch');
    }
    const request = context.switchToHttp().getRequest<AuthorizationRequest>();
    if (!request.user?.userId)
      throw new ForbiddenException('Current actor is required');
    const actor = await this.authorization.currentActor(request.user.userId);
    if (contract.mode === 'contained')
      throw new ForbiddenException('This capability has no approved authority');
    if (contract.mode === 'targets') {
      await this.authorization.authorize(
        contract.permission,
        routeTargets(contract, request),
        actor.id,
      );
    } else if (contract.mode === 'template') {
      const targets = routeTargets(contract, request);
      const template = targets.find((target) => target.kind === 'template');
      if (!template)
        throw new ForbiddenException('Template target is required');
      await this.authorization.authorizeTemplate(
        template.id,
        contract.permission !== 'projects:view' &&
          key !== 'WorkflowTemplatesController.createWorkflowFromTemplate',
        actor.id,
      );
      const projects = targets.filter((target) => target.kind !== 'template');
      if (projects.length)
        await this.authorization.authorize(
          contract.permission,
          projects,
          actor.id,
        );
    } else if (
      contract.mode === 'tenant-session' &&
      [
        'SessionController.getAllSessions',
        'SessionController.getSessionStats',
        'SessionController.cleanupExpiredSessions',
      ].includes(key) &&
      !actor.isSuperAdmin
    ) {
      throw new ForbiddenException('Current tenant administrator is required');
    }
    return true;
  }
}

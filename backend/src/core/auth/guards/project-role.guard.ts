import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ProjectRole } from '../../../membership/enums/project-role.enum';
import { TargetAuthorizationService } from '../authorization/target-authorization.service';
import {
  PERMISSION_ROUTES,
  routeTargets,
  type AuthorizationRequest,
} from '../authorization/permission-routes';

export const REQUIRED_PROJECT_ROLES_KEY = 'required_project_roles';

@Injectable()
export class ProjectRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<ProjectRole[]>(
      REQUIRED_PROJECT_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!roles?.length) return true;
    const contract =
      PERMISSION_ROUTES[
        `${context.getClass().name}.${context.getHandler().name}`
      ];
    if (!contract || contract.mode !== 'targets')
      throw new ForbiddenException('Unclassified project role target');
    await this.authorization.requireProjectRole(
      routeTargets(
        contract,
        context.switchToHttp().getRequest<AuthorizationRequest>(),
      ),
      roles,
    );
    return true;
  }
}

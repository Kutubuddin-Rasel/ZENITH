import { Injectable, NotImplementedException } from '@nestjs/common';
import type {
  CreateRoleCommand,
  DeleteRoleCommand,
  IRoleCommandService,
  RoleDetails,
  UpdateRolePermissionsCommand,
} from '../interfaces/rbac.interfaces';

@Injectable()
export class RoleCommandService implements IRoleCommandService {
  createCustomRole(_command: CreateRoleCommand): Promise<RoleDetails> {
    return this.unavailable();
  }
  updateRolePermissions(
    _command: UpdateRolePermissionsCommand,
  ): Promise<RoleDetails> {
    return this.unavailable();
  }
  deleteRole(_command: DeleteRoleCommand): Promise<void> {
    return this.unavailable();
  }

  private unavailable(): never {
    // Organization-wide role administration has no approved privileged/audit contract.
    throw new NotImplementedException('ROLE_ADMINISTRATION_UNAVAILABLE');
  }
}

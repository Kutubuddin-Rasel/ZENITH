import {
  Body,
  Controller,
  HttpException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Request,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { UpdateProjectSecurityPolicyDto } from './dto/project-security-policy.dto';
import { ProjectSecurityPolicyCommandService } from './services/project-security-policy-command.service';

interface AuthRequest {
  user: {
    userId: string;
    isSuperAdmin: boolean;
  };
}

/**
 * ProjectSecurityPolicyController
 *
 * HTTP edge over the security-policy command service. Reads
 * (`GET /security-policy`) are routed through the command service's
 * `getOrCreate` because the UI binds against a non-null shape — the
 * read-side `IProjectSecurityPolicyQuery` token returns `null` when
 * no policy row exists (used by the auth guard fast path), which is
 * not the contract the settings UI expects.
 */
@Controller('projects')
@UseGuards(JwtAuthGuard)
export class ProjectSecurityPolicyController {
  constructor(
    private readonly policyCommand: ProjectSecurityPolicyCommandService,
  ) {}

  @Get(':id/security-policy')
  @RequirePermission('projects:settings')
  async getPolicy(@Param('id') projectId: string) {
    return this.policyCommand.getOrCreate(projectId);
  }

  @Patch(':id/security-policy')
  @RequirePermission('projects:settings')
  @HttpCode(HttpStatus.OK)
  async updatePolicy(
    @Param('id') projectId: string,
    @Body() dto: UpdateProjectSecurityPolicyDto,
    @Request() req: AuthRequest,
  ) {
    return this.policyCommand.update(projectId, req.user.userId, dto);
  }

  @Get(':id/security-policy/compliance')
  @RequirePermission('projects:settings')
  getCompliance() {
    throw new HttpException(
      {
        message:
          'COMPLIANCE_UNAVAILABLE: Compliance criteria have not been approved (D-04)',
      },
      HttpStatus.NOT_IMPLEMENTED,
    );
  }
}

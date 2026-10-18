import {
  CreateIntegrationInputDto,
  UpdateIntegrationInputDto,
} from '../dto/integration.dto';
import { safeDiagnostic } from '../../common/logging/safe-diagnostic.util';
import {
  toIntegrationResponse,
  toSyncLogResponse,
} from '../dto/integration-response.dto';
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Headers,
  RawBodyRequest,
  Req,
  Res,
  BadRequestException,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { Response } from 'express';
import { IntegrationService } from '../services/integration.service';
import {
  SlackIntegrationService,
  SlackCommand,
} from '../services/slack-integration.service';
import {
  GitHubIntegrationService,
  GitHubWebhookPayload,
} from '../services/github-integration.service';
import {
  JiraIntegrationService,
  JiraWebhookPayload,
} from '../services/jira-integration.service';
import { GoogleWorkspaceIntegrationService } from '../services/google-workspace-integration.service';
import {
  MicrosoftTeamsIntegrationService,
  TeamsNotification,
} from '../services/microsoft-teams-integration.service';
import {
  TrelloIntegrationService,
  TrelloWebhookPayload,
} from '../services/trello-integration.service';
import {
  UniversalSearchService,
  SearchQuery,
} from '../services/universal-search.service';
import { WebhookVerificationService } from '../services/webhook-verification.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../../core/auth/decorators/require-permission.decorator';
import { IntegrationType } from '../entities/integration.entity';
import { IntegrationOwnershipGuard } from '../guards/integration-ownership.guard';
import {
  SyncSlackChannelsDto,
  SyncSlackUsersDto,
  SyncSlackMessagesDto,
  SendSlackNotificationDto,
} from '../dto/sync.dto';
import { SuperAdminGuard } from '../../core/auth/guards/super-admin.guard';
import { ConfigService } from '@nestjs/config';
import { GitHubAppService } from '../services/github-app.service';
import { Logger } from '@nestjs/common';
import { Public } from '../../auth/decorators/public.decorator';
import { InboundCallbackService } from '../services/inbound-callback.service';
import {
  CALLBACK_COOKIE,
  CALLBACK_COOKIE_PATH,
} from '../services/callback-state.service';

interface CallbackRequest {
  headers: { authorization?: string };
  cookies?: Record<string, unknown>;
  query: Record<string, unknown>;
}

interface AuthenticatedRequest {
  user: {
    id: string;
    organizationId?: string;
    email: string;
  };
}

/**
 * Helper to enforce organization context for multi-tenant security.
 * Throws BadRequestException if organizationId is missing.
 */
function getRequiredOrganizationId(req: AuthenticatedRequest): string {
  if (!req.user.organizationId) {
    throw new BadRequestException(
      'Organization context required. Please re-authenticate.',
    );
  }
  return req.user.organizationId;
}

// interface SlackWebhookBody {
//   token: string;
//   team_id: string;
//   api_app_id: string;
//   event: Record<string, unknown>;
//   type: string;
//   event_id: string;
//   event_time: number;
//   authed_users: string[];
// }

interface JiraIssueData {
  id: string;
  key: string;
  summary: string;
  description: string;
  status: {
    name: string;
    statusCategory: {
      name: string;
    };
  };
  priority: {
    name: string;
  };
  issueType: {
    name: string;
    iconUrl: string;
  };
  assignee: {
    displayName: string;
    emailAddress: string;
    avatarUrls: {
      '48x48': string;
    };
  } | null;
  reporter: {
    displayName: string;
    emailAddress: string;
    avatarUrls: {
      '48x48': string;
    };
  };
  created: string;
  updated: string;
  resolution: {
    name: string;
  } | null;
  labels: string[];
  components: Array<{
    name: string;
  }>;
  fixVersions: Array<{
    name: string;
  }>;
  project: {
    key: string;
    name: string;
  };
  customFields: Record<string, unknown>;
}

interface LocalIssueData {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee?: string;
  labels?: string[];
  [key: string]: unknown; // Index signature for Record<string, unknown> compatibility
}

interface GoogleEventData {
  summary: string;
  description?: string;
  start: {
    dateTime: string;
    timeZone: string;
  };
  end: {
    dateTime: string;
    timeZone: string;
  };
  attendees?: Array<{
    email: string;
    displayName: string;
    responseStatus: string;
  }>;
}

interface TeamsMeetingData {
  subject: string;
  startDateTime: string;
  endDateTime: string;
  attendees: string[];
}

interface TrelloCardData {
  name: string;
  desc?: string;
  due?: string;
  idMembers?: string[];
  labels?: Array<{
    id: string;
    name: string;
    color: string;
  }>;
}

interface SearchContentItem {
  id: string;
  title: string;
  content: string;
  source: string;
  metadata: Record<string, unknown>;
  [key: string]: unknown; // Index signature for compatibility
}

@Controller('api/integrations')
@UseGuards(JwtAuthGuard)
export class IntegrationController {
  private readonly logger = new Logger(IntegrationController.name);

  constructor(
    private readonly integrationService: IntegrationService,
    private readonly webhookVerificationService: WebhookVerificationService,
    private readonly slackIntegrationService: SlackIntegrationService,
    private readonly githubIntegrationService: GitHubIntegrationService,
    private readonly jiraIntegrationService: JiraIntegrationService,
    private readonly googleWorkspaceIntegrationService: GoogleWorkspaceIntegrationService,
    private readonly microsoftTeamsIntegrationService: MicrosoftTeamsIntegrationService,
    private readonly trelloIntegrationService: TrelloIntegrationService,
    private readonly universalSearchService: UniversalSearchService,
    private readonly githubAppService: GitHubAppService,
    private readonly configService: ConfigService,
    private readonly callbacks: InboundCallbackService,
  ) {}

  @Post()
  @UseGuards(SuperAdminGuard)
  async createIntegration(
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateIntegrationInputDto,
  ) {
    // const userId = req.user.id;
    const organizationId = getRequiredOrganizationId(req);

    return toIntegrationResponse(
      await this.integrationService.createIntegration({
        ...dto,
        organizationId,
      }),
    );
  }

  @Get()
  async getIntegrations(@Request() req: AuthenticatedRequest) {
    const organizationId = getRequiredOrganizationId(req);
    return (await this.integrationService.getIntegrations(organizationId)).map(
      toIntegrationResponse,
    );
  }

  @Get(':id')
  async getIntegration(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    return toIntegrationResponse(
      await this.integrationService.getIntegration(id, organizationId),
    );
  }

  @Put(':id')
  @UseGuards(SuperAdminGuard)
  async updateIntegration(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateIntegrationInputDto,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    return toIntegrationResponse(
      await this.integrationService.updateIntegration(id, organizationId, dto),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(SuperAdminGuard)
  async deleteIntegration(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    await this.integrationService.deleteIntegration(id, organizationId);
  }

  @Post(':id/sync')
  @UseGuards(SuperAdminGuard)
  async syncIntegration(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    return toSyncLogResponse(
      await this.integrationService.syncIntegration(id, organizationId),
    );
  }

  @Get(':id/health')
  async getIntegrationHealth(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    return await this.integrationService.getIntegrationHealth(
      id,
      organizationId,
    );
  }

  @Post(':id/test')
  @UseGuards(SuperAdminGuard)
  async testIntegration(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    const isConnected = await this.integrationService.testIntegration(
      id,
      organizationId,
    );
    return { connected: isConnected };
  }

  @Get(':id/logs')
  async getSyncLogs(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Query('limit') limit?: number,
  ) {
    const organizationId = getRequiredOrganizationId(req);
    return (
      await this.integrationService.getSyncLogs(id, organizationId, limit)
    ).map(toSyncLogResponse);
  }

  // Slack-specific endpoints
  // OAuth flow is now handled by OAuthController
  // See: /api/integrations/oauth/slack/authorize

  @Post('slack/webhook')
  handleSlackWebhook(
    @Body() _body: unknown,
    @Headers('x-slack-signature') _signature: string,
    @Headers('x-slack-request-timestamp') _timestamp: string,
    @Req() _req: RawBodyRequest<Request>,
  ) {
    throw new NotImplementedException(
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    );
  }

  @Post('slack/command')
  handleSlackCommand(@Body() _command: SlackCommand) {
    throw new NotImplementedException(
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    );
  }

  /**
   * Handle Slack interactive events (modal submissions, button clicks, etc.)
   * Slack sends these as form-encoded payload string in a 'payload' field.
   */
  @Post('slack/interactivity')
  handleSlackInteractivity(
    @Body() _body: { payload: string },
    @Headers('x-slack-signature') _signature: string,
    @Headers('x-slack-request-timestamp') _timestamp: string,
    @Req() _req: RawBodyRequest<Request>,
  ) {
    throw new NotImplementedException(
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    );
  }

  @Post('slack/notify')
  @UseGuards(IntegrationOwnershipGuard)
  async sendSlackNotification(@Body() dto: SendSlackNotificationDto) {
    return await this.slackIntegrationService.sendNotification(
      dto.integrationId,
      dto.message,
    );
  }

  @Post('slack/sync-channels')
  @UseGuards(IntegrationOwnershipGuard)
  async syncSlackChannels(@Body() dto: SyncSlackChannelsDto) {
    return await this.slackIntegrationService.syncChannels(dto.integrationId);
  }

  @Post('slack/sync-users')
  @UseGuards(IntegrationOwnershipGuard)
  async syncSlackUsers(@Body() dto: SyncSlackUsersDto) {
    return await this.slackIntegrationService.syncUsers(dto.integrationId);
  }

  @Post('slack/sync-messages')
  @UseGuards(IntegrationOwnershipGuard)
  async syncSlackMessages(@Body() dto: SyncSlackMessagesDto) {
    return (await this.slackIntegrationService.syncMessages(
      dto.integrationId,
      dto.channelId,
      dto.limit,
    )) as unknown as Record<string, unknown>[];
  }

  // GitHub-specific endpoints
  @Post('github/webhook')
  handleGitHubWebhook(
    @Body() _payload: GitHubWebhookPayload,
    @Headers('x-hub-signature-256') _signature: string,
    @Req() _req: RawBodyRequest<Request>,
  ) {
    throw new NotImplementedException(
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    );
  }

  @Post('github/sync-repositories')
  async syncGitHubRepositories(@Body() body: { integrationId: string }) {
    return await this.githubIntegrationService.syncRepositories(
      body.integrationId,
    );
  }

  @Post('github/sync-issues')
  async syncGitHubIssues(
    @Body() body: { integrationId: string; repository: string },
  ) {
    return await this.githubIntegrationService.syncIssues(
      body.integrationId,
      body.repository,
    );
  }

  @Post('github/sync-pull-requests')
  async syncGitHubPullRequests(
    @Body() body: { integrationId: string; repository: string },
  ) {
    return await this.githubIntegrationService.syncPullRequests(
      body.integrationId,
      body.repository,
    );
  }

  @Post('github/sync-commits')
  async syncGitHubCommits(
    @Body()
    body: {
      integrationId: string;
      repository: string;
      branch?: string;
    },
  ) {
    return await this.githubIntegrationService.syncCommits(
      body.integrationId,
      body.repository,
      body.branch,
    );
  }

  /**
   * List user's accessible GitHub repositories.
   * Used to populate dropdown in project integration settings.
   * Supports both GitHub App (installation tokens) and legacy OAuth integrations.
   */
  @Get('github/repos')
  async listGitHubRepositories(@Request() req: AuthenticatedRequest) {
    const organizationId = getRequiredOrganizationId(req);

    // Find the GitHub integration for this organization
    const integrations =
      await this.integrationService.getIntegrations(organizationId);

    // Debug logging
    this.logger.debug(
      `Found ${integrations.length} total integrations for org ${organizationId}`,
    );
    const githubIntegrations = integrations.filter(
      (i) => i.type === IntegrationType.GITHUB,
    );
    this.logger.debug(`Found ${githubIntegrations.length} GitHub integrations`);
    githubIntegrations.forEach((gi, idx) => {
      this.logger.debug(
        `  [${idx}] id=${gi.id}, isActive=${gi.isActive}, installationId=${gi.installationId}, isLegacyOAuth=${gi.isLegacyOAuth}`,
      );
    });

    const githubIntegration = integrations.find(
      (i) => i.type === IntegrationType.GITHUB && i.isActive,
    );

    if (!githubIntegration) {
      // Check if there's a disabled integration that can be re-enabled
      const disabledIntegration = integrations.find(
        (i) =>
          i.type === IntegrationType.GITHUB && !i.isActive && i.installationId,
      );

      this.logger.debug(
        'No active GitHub integration found - returning connected=false',
      );
      return {
        connected: false,
        repositories: [],
        hasDisabledIntegration: !!disabledIntegration,
        disabledIntegrationId: disabledIntegration?.id,
      };
    }

    this.logger.debug(`Using GitHub integration: ${githubIntegration.id}`);

    // Check if this is a GitHub App integration (has installationId, not legacy OAuth)
    if (githubIntegration.installationId && !githubIntegration.isLegacyOAuth) {
      try {
        // Use GitHub App's installation token to list repos
        const repos = await this.githubAppService.listInstallationRepositories(
          githubIntegration.installationId,
        );
        return {
          connected: true,
          integrationId: githubIntegration.id,
          isGitHubApp: true,
          repositories: repos,
        };
      } catch (error) {
        this.logger.error(
          'Failed to list GitHub App repos:',
          safeDiagnostic(error),
        );
        // Still return connected=true since the integration exists
        return {
          connected: true,
          integrationId: githubIntegration.id,
          isGitHubApp: true,
          repositories:
            githubIntegration.config?.repositories?.map((r: string) => ({
              full_name: r,
              name: r.split('/').pop() || r,
              private: false,
              description: null,
            })) || [],
          error: 'Failed to fetch latest repos from GitHub',
        };
      }
    }

    // Legacy OAuth flow
    try {
      const repos = await this.githubIntegrationService.listUserRepositories(
        githubIntegration.id,
      );
      return {
        connected: true,
        integrationId: githubIntegration.id,
        isGitHubApp: false,
        repositories: repos,
      };
    } catch (error) {
      this.logger.error('Failed to list OAuth repos:', safeDiagnostic(error));
      return {
        connected: true,
        integrationId: githubIntegration.id,
        isGitHubApp: false,
        repositories: [],
        error: 'Failed to fetch repos from GitHub',
      };
    }
  }

  /**
   * Disable the GitHub integration (soft disconnect).
   * Sets isActive=false but keeps the record for easy re-enablement.
   */
  @Post('github/disable')
  async disableGitHub(@Request() req: AuthenticatedRequest) {
    const organizationId = getRequiredOrganizationId(req);

    // Find the active GitHub integration
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const githubIntegration = integrations.find(
      (i) => i.type === IntegrationType.GITHUB && i.isActive,
    );

    if (!githubIntegration) {
      throw new NotFoundException('No active GitHub integration found');
    }

    this.logger.log(
      `Disabling GitHub integration ${githubIntegration.id} for org ${organizationId}`,
    );

    // Soft disable - just set isActive to false
    await this.integrationService.updateIntegration(
      githubIntegration.id,
      organizationId,
      {
        isActive: false,
      },
    );

    this.logger.log(
      `GitHub integration ${githubIntegration.id} disabled successfully`,
    );

    return {
      success: true,
      message: 'GitHub integration disabled. You can re-enable it anytime.',
      integrationId: githubIntegration.id,
    };
  }

  /**
   * Enable a previously disabled GitHub integration.
   * Reactivates an existing integration without requiring reinstallation.
   */
  @Post('github/enable')
  async enableGitHub(@Request() req: AuthenticatedRequest) {
    const organizationId = getRequiredOrganizationId(req);

    // Find a disabled GitHub integration
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const disabledIntegration = integrations.find(
      (i) =>
        i.type === IntegrationType.GITHUB && !i.isActive && i.installationId,
    );

    if (!disabledIntegration) {
      throw new NotFoundException('No disabled GitHub integration found');
    }

    this.logger.log(
      `Enabling GitHub integration ${disabledIntegration.id} for org ${organizationId}`,
    );

    // Verify the GitHub installation still exists
    try {
      await this.githubAppService.getInstallationToken(
        disabledIntegration.installationId!,
      );
      this.logger.log(
        `GitHub installation ${disabledIntegration.installationId} verified`,
      );
    } catch (error) {
      this.logger.error(
        `GitHub installation ${disabledIntegration.installationId} no longer valid:`,
        safeDiagnostic(error),
      );
      throw new BadRequestException(
        'The GitHub App was uninstalled from GitHub. Please connect again to reinstall.',
      );
    }

    // Re-enable the integration
    await this.integrationService.updateIntegration(
      disabledIntegration.id,
      organizationId,
      {
        isActive: true,
      },
    );

    this.logger.log(
      `GitHub integration ${disabledIntegration.id} enabled successfully`,
    );

    return {
      success: true,
      message: 'GitHub integration re-enabled successfully',
      integrationId: disabledIntegration.id,
    };
  }

  /**
   * Remove the GitHub integration completely.
   * This calls the GitHub API to uninstall the app and marks the integration as removed.
   */
  @Delete('github/remove')
  async removeGitHub(@Request() req: AuthenticatedRequest) {
    const organizationId = getRequiredOrganizationId(req);

    // Find any GitHub integration (active or disabled)
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const githubIntegration = integrations.find(
      (i) => i.type === IntegrationType.GITHUB && i.installationId,
    );

    if (!githubIntegration) {
      throw new NotFoundException('No GitHub integration found');
    }

    this.logger.log(
      `Removing GitHub integration ${githubIntegration.id} for org ${organizationId}`,
    );
    this.logger.log(
      `Uninstalling GitHub App installation ${githubIntegration.installationId}`,
    );

    // Call GitHub API to delete the installation
    try {
      await this.githubAppService.deleteInstallation(
        githubIntegration.installationId!,
      );
      this.logger.log(
        `GitHub installation ${githubIntegration.installationId} deleted from GitHub`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to delete GitHub installation:`,
        safeDiagnostic(error),
      );
      // Continue anyway - user might have already uninstalled from GitHub
    }

    // Mark as inactive (the GitHub installation is now deleted)
    await this.integrationService.updateIntegration(
      githubIntegration.id,
      organizationId,
      {
        isActive: false,
      },
    );

    this.logger.log(
      `GitHub integration ${githubIntegration.id} removed successfully`,
    );

    return {
      success: true,
      message: 'GitHub integration fully removed',
      integrationId: githubIntegration.id,
    };
  }
  /**
   * Get the current GitHub repository linked to a project.
   */
  @Get('projects/:projectId/github/link')
  @RequirePermission('projects:view')
  async getProjectGitHubLink(
    @Param('projectId') projectId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);

    // Find the GitHub integration for this organization
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const githubIntegration = integrations.find(
      (i) => i.type === IntegrationType.GITHUB && i.isActive,
    );

    if (!githubIntegration) {
      return { connected: false, link: null };
    }

    const link = await this.githubIntegrationService.getProjectRepositoryLink(
      githubIntegration.id,
      projectId,
    );

    return {
      connected: true,
      integrationId: githubIntegration.id,
      link,
    };
  }

  /**
   * Link a GitHub repository to a project.
   * Requires current project update authority.
   */
  @Post('projects/:projectId/github/link')
  @RequirePermission('projects:update')
  async linkProjectToGitHubRepository(
    @Param('projectId') projectId: string,
    @Body() body: { repositoryFullName: string; projectKey: string },
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);

    // Find the GitHub integration for this organization
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const githubIntegration = integrations.find(
      (i) => i.type === IntegrationType.GITHUB && i.isActive,
    );

    if (!githubIntegration) {
      throw new BadRequestException('GitHub integration not connected');
    }

    // Register the link
    await this.githubIntegrationService.registerRepositoryProjectLink(
      githubIntegration.id,
      body.repositoryFullName,
      projectId,
      body.projectKey,
    );

    return {
      success: true,
      link: {
        repositoryFullName: body.repositoryFullName,
        projectKey: body.projectKey,
        linkedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * Unlink a GitHub repository from a project.
   */
  @Delete('projects/:projectId/github/link')
  @RequirePermission('projects:update')
  async unlinkProjectFromGitHubRepository(
    @Param('projectId') projectId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const organizationId = getRequiredOrganizationId(req);

    // Find the GitHub integration for this organization
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const githubIntegration = integrations.find(
      (i) => i.type === IntegrationType.GITHUB && i.isActive,
    );

    if (!githubIntegration) {
      throw new BadRequestException('GitHub integration not connected');
    }

    const unlinked =
      await this.githubIntegrationService.unlinkProjectFromRepository(
        githubIntegration.id,
        projectId,
      );

    return { success: unlinked };
  }

  // ========================================
  // GitHub App Endpoints (Enterprise)
  // ========================================

  /**
   * Webhook handler for GitHub App events.
   * Handles installation and repository change events.
   * @Public() - No auth required, requests come from GitHub
   */
  @Public()
  @Post('github-app/webhook')
  @HttpCode(HttpStatus.OK)
  async handleGitHubAppWebhook(
    @Headers('x-github-event') event: unknown,
    @Headers('x-hub-signature-256') signature: unknown,
    @Headers('x-github-delivery') deliveryId: unknown,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.callbacks.handleGitHubWebhook(
      req.rawBody,
      signature,
      event,
      deliveryId,
    );
  }

  /**
   * Get GitHub App installation URL.
   * Redirects user to GitHub to install the app.
   */
  @Get('github-app/setup')
  @UseGuards(JwtAuthGuard)
  async getGitHubAppInstallUrl(
    @Req() req: CallbackRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (Object.keys(req.query).length)
      throw new BadRequestException('Unsupported installation parameter');
    const issued = await this.callbacks.initiateInstallation(
      req.headers.authorization?.replace(/^Bearer\s+/i, '') || '',
    );
    res.cookie(CALLBACK_COOKIE, issued.browserProof, {
      httpOnly: true,
      sameSite: 'lax',
      path: CALLBACK_COOKIE_PATH,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      maxAge: Math.max(0, issued.expiresAt - Date.now()),
    });
    return {
      installUrl: issued.installUrl,
      appId: issued.appId,
      configured: true,
    };
  }

  /**
   * Callback after GitHub App installation.
   * Advances one-use initiation state, then proves the user's installation access.
   */
  @Public()
  @Get('github-app/callback')
  async handleGitHubAppCallback(
    @Query('installation_id') installationId: unknown,
    @Query('setup_action') setupAction: unknown,
    @Query('state') state: unknown,
    @Query('code') code: unknown,
    @Req() req: CallbackRequest,
    @Res() res: Response,
  ) {
    if (
      Object.keys(req.query).some(
        (key) =>
          !['installation_id', 'setup_action', 'state', 'code'].includes(key),
      )
    )
      throw new BadRequestException('Unsupported installation parameter');
    const abort = new AbortController();
    res.once('close', () => {
      if (!res.writableFinished) abort.abort();
    });
    let result: { redirect: string; continued: boolean };
    try {
      result = await this.callbacks.completeInstallation(
        state,
        req.cookies?.[CALLBACK_COOKIE],
        installationId,
        code,
        setupAction,
        abort.signal,
        req.headers.authorization?.replace(/^Bearer\s+/i, ''),
      );
    } catch (error) {
      if (!res.headersSent && !res.destroyed)
        res.clearCookie(CALLBACK_COOKIE, { path: CALLBACK_COOKIE_PATH });
      throw error;
    }
    if (!result.continued)
      res.clearCookie(CALLBACK_COOKIE, { path: CALLBACK_COOKIE_PATH });
    return res.redirect(result.redirect);
  }

  /**
   * Check if GitHub App is configured.
   */
  @Get('github-app/status')
  @UseGuards(JwtAuthGuard)
  async getGitHubAppStatus(@Request() req: AuthenticatedRequest) {
    const organizationId = getRequiredOrganizationId(req);
    const configured = this.githubAppService.isConfigured();

    // Check if there's an existing GitHub App integration
    const integrations =
      await this.integrationService.getIntegrations(organizationId);
    const githubAppIntegration = integrations.find(
      (i) =>
        i.type === IntegrationType.GITHUB &&
        i.installationId &&
        !i.isLegacyOAuth,
    );

    return {
      configured,
      hasInstallation: !!githubAppIntegration,
      integration: githubAppIntegration
        ? {
            id: githubAppIntegration.id,
            accountLogin: githubAppIntegration.accountLogin,
            accountType: githubAppIntegration.accountType,
            installationId: githubAppIntegration.installationId,
          }
        : null,
    };
  }
  @Post('jira/webhook')
  handleJiraWebhook(
    @Body() _payload: JiraWebhookPayload,
    @Query('secret') _webhookSecret: string,
  ) {
    throw new NotImplementedException(
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    );
  }

  @Post('jira/sync-projects')
  async syncJiraProjects(@Body() body: { integrationId: string }) {
    return await this.jiraIntegrationService.syncProjects(body.integrationId);
  }

  @Post('jira/sync-issues')
  async syncJiraIssues(
    @Body() body: { integrationId: string; projectKey: string },
  ) {
    return await this.jiraIntegrationService.syncIssues(
      body.integrationId,
      body.projectKey,
    );
  }

  @Post('jira/import-issue')
  async importJiraIssue(
    @Body()
    body: {
      integrationId: string;
      jiraIssue: JiraIssueData;
      targetProjectId: string;
    },
  ) {
    return (await this.jiraIntegrationService.importIssue(
      body.integrationId,
      body.jiraIssue,
      body.targetProjectId,
    )) as Record<string, unknown>;
  }

  @Post('jira/export-issue')
  async exportJiraIssue(
    @Body()
    body: {
      integrationId: string;
      localIssue: LocalIssueData;
      jiraProjectKey: string;
    },
  ) {
    return await this.jiraIntegrationService.exportIssue(
      body.integrationId,
      body.localIssue,
      body.jiraProjectKey,
    );
  }

  @Post('jira/sync-status')
  async syncJiraIssueStatus(
    @Body()
    body: {
      integrationId: string;
      jiraIssueKey: string;
      newStatus: string;
    },
  ) {
    return await this.jiraIntegrationService.syncIssueStatus(
      body.integrationId,
      body.jiraIssueKey,
      body.newStatus,
    );
  }

  // Google Workspace-specific endpoints
  @Post('google/sync-calendar')
  async syncGoogleCalendar(
    @Body() body: { integrationId: string; calendarId?: string },
  ) {
    return await this.googleWorkspaceIntegrationService.syncCalendarEvents(
      body.integrationId,
      body.calendarId,
    );
  }

  @Post('google/sync-drive')
  async syncGoogleDrive(
    @Body() body: { integrationId: string; folderId?: string },
  ) {
    return await this.googleWorkspaceIntegrationService.syncDriveFiles(
      body.integrationId,
      body.folderId,
    );
  }

  @Post('google/sync-gmail')
  async syncGmail(@Body() body: { integrationId: string; query?: string }) {
    return await this.googleWorkspaceIntegrationService.syncGmailMessages(
      body.integrationId,
      body.query,
    );
  }

  @Post('google/create-event')
  async createGoogleEvent(
    @Body() body: { integrationId: string; eventData: GoogleEventData },
  ) {
    return await this.googleWorkspaceIntegrationService.createCalendarEvent(
      body.integrationId,
      body.eventData,
    );
  }

  @Post('google/send-notification')
  async sendGmailNotification(
    @Body()
    body: {
      integrationId: string;
      to: string;
      subject: string;
      body: string;
    },
  ) {
    return await this.googleWorkspaceIntegrationService.sendGmailNotification(
      body.integrationId,
      body.to,
      body.subject,
      body.body,
    );
  }

  // Microsoft Teams-specific endpoints
  @Post('teams/sync-channels')
  async syncTeamsChannels(
    @Body() body: { integrationId: string; teamId: string },
  ) {
    return await this.microsoftTeamsIntegrationService.syncChannels(
      body.integrationId,
      body.teamId,
    );
  }

  @Post('teams/sync-messages')
  async syncTeamsMessages(
    @Body() body: { integrationId: string; teamId: string; channelId: string },
  ) {
    return await this.microsoftTeamsIntegrationService.syncMessages(
      body.integrationId,
      body.teamId,
      body.channelId,
    );
  }

  @Post('teams/sync-meetings')
  async syncTeamsMeetings(
    @Body() body: { integrationId: string; userId: string },
  ) {
    return await this.microsoftTeamsIntegrationService.syncMeetings(
      body.integrationId,
      body.userId,
    );
  }

  @Post('teams/send-notification')
  async sendTeamsNotification(
    @Body() body: { integrationId: string; notification: TeamsNotification },
  ) {
    return await this.microsoftTeamsIntegrationService.sendNotification(
      body.integrationId,
      body.notification,
    );
  }

  @Post('teams/create-meeting')
  async createTeamsMeeting(
    @Body() body: { integrationId: string; meetingData: TeamsMeetingData },
  ) {
    return await this.microsoftTeamsIntegrationService.createMeeting(
      body.integrationId,
      body.meetingData,
    );
  }

  // Trello-specific endpoints
  @Post('trello/webhook')
  handleTrelloWebhook(
    @Body() _payload: TrelloWebhookPayload,
    @Headers('x-trello-webhook') _signature: string,
    @Req() _req: RawBodyRequest<Request>,
  ) {
    throw new NotImplementedException(
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    );
  }

  @Post('trello/sync-boards')
  async syncTrelloBoards(@Body() body: { integrationId: string }) {
    return await this.trelloIntegrationService.syncBoards(body.integrationId);
  }

  @Post('trello/sync-cards')
  async syncTrelloCards(
    @Body() body: { integrationId: string; boardId: string },
  ) {
    return await this.trelloIntegrationService.syncCards(
      body.integrationId,
      body.boardId,
    );
  }

  @Post('trello/sync-lists')
  async syncTrelloLists(
    @Body() body: { integrationId: string; boardId: string },
  ) {
    return await this.trelloIntegrationService.syncLists(
      body.integrationId,
      body.boardId,
    );
  }

  @Post('trello/create-card')
  async createTrelloCard(
    @Body()
    body: {
      integrationId: string;
      listId: string;
      cardData: TrelloCardData;
    },
  ) {
    return await this.trelloIntegrationService.createCard(
      body.integrationId,
      body.listId,
      body.cardData,
    );
  }

  @Post('trello/update-card-status')
  async updateTrelloCardStatus(
    @Body() body: { integrationId: string; cardId: string; listId: string },
  ) {
    return await this.trelloIntegrationService.updateCardStatus(
      body.integrationId,
      body.cardId,
      body.listId,
    );
  }

  // Universal search endpoints
  @Get('search/universal')
  async universalSearch(@Query() query: SearchQuery) {
    return await this.universalSearchService.search(query);
  }

  @Get('search/suggestions')
  async getSearchSuggestions(@Query('q') query: string) {
    return await this.universalSearchService.getSearchSuggestions(query);
  }

  @Get('search/popular')
  async getPopularSearches(@Query('limit') limit?: number) {
    return await this.universalSearchService.getPopularSearches(limit);
  }

  @Get('search/analytics')
  async getSearchAnalytics(@Query('days') days?: number) {
    return (await this.universalSearchService.getSearchAnalytics(
      days,
    )) as Record<string, unknown>;
  }

  @Post('search/index')
  async indexContent(
    @Body() body: { integrationId: string; content: SearchContentItem[] },
  ) {
    await this.universalSearchService.indexExternalContent(
      body.integrationId,
      body.content,
    );
    return { indexed: true };
  }
}

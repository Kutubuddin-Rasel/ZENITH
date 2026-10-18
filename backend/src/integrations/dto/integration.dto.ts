import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsDate,
  IsArray,
  IsEnum,
  IsBoolean,
  ValidateNested,
} from 'class-validator';
import {
  IntegrationType,
  type IntegrationConfig,
} from '../entities/integration.entity';
import {
  IsString,
  IsOptional,
  IsObject,
  IsNumber,
  Min,
  IsNotEmpty,
} from 'class-validator';

/**
 * DTO for sync operations that require only integration ID.
 */
export class IntegrationIdDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;
}

/**
 * DTO for GitHub repository sync.
 */
export class SyncRepositoryDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @IsString()
  @IsNotEmpty()
  repository: string;
}

/**
 * DTO for GitHub commits sync.
 */
export class SyncCommitsDto extends SyncRepositoryDto {
  @IsString()
  @IsOptional()
  branch?: string;
}

/**
 * DTO for Slack channel sync.
 */
export class SyncSlackMessagesDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @IsString()
  @IsNotEmpty()
  channelId: string;

  @IsNumber()
  @IsOptional()
  @Min(1)
  limit?: number;
}

/**
 * DTO for Slack notification.
 */
export class SlackNotificationDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @IsObject()
  message: {
    channel: string;
    text: string;
    blocks?: unknown[];
  };
}

/**
 * DTO for Jira project sync.
 */
export class SyncJiraIssuesDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @IsString()
  @IsNotEmpty()
  projectKey: string;
}

/**
 * DTO for Teams channel sync.
 */
export class SyncTeamsChannelsDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @IsString()
  @IsNotEmpty()
  teamId: string;
}

/**
 * DTO for Teams messages sync.
 */
export class SyncTeamsMessagesDto extends SyncTeamsChannelsDto {
  @IsString()
  @IsNotEmpty()
  channelId: string;
}

/**
 * DTO for Trello board sync.
 */
export class SyncTrelloBoardDto {
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @IsString()
  @IsNotEmpty()
  boardId: string;
}

/**
 * DTO for universal search query.
 */
export class SearchQueryDto {
  @IsString()
  @IsNotEmpty()
  query: string;

  @IsOptional()
  sources?: string[];

  @IsString()
  @IsOptional()
  contentType?: string;

  @IsNumber()
  @IsOptional()
  @Min(1)
  limit?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  offset?: number;
}

export class IntegrationAuthInputDto {
  @IsIn(['oauth', 'api_key', 'webhook'])
  type: 'oauth' | 'api_key' | 'webhook';

  @IsOptional() @IsString() accessToken?: string;
  @IsOptional() @IsString() refreshToken?: string;
  @IsOptional() @IsString() clientSecret?: string;
  @IsOptional() @IsString() apiKey?: string;
  @IsOptional() @IsString() webhookSecret?: string;
  @IsOptional() @Type(() => Date) @IsDate() expiresAt?: Date;
  @IsOptional() @IsArray() @IsString({ each: true }) scopes?: string[];
}

export class CreateIntegrationInputDto {
  @IsString() @IsNotEmpty() name: string;
  @IsEnum(IntegrationType) type: IntegrationType;
  @IsObject() config: IntegrationConfig;
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => IntegrationAuthInputDto)
  authConfig: IntegrationAuthInputDto;
}

export class UpdateIntegrationInputDto {
  @IsOptional() @IsString() @IsNotEmpty() name?: string;
  @IsOptional() @IsObject() config?: IntegrationConfig;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional()
  @ValidateNested()
  @Type(() => IntegrationAuthInputDto)
  authConfig?: IntegrationAuthInputDto;
}

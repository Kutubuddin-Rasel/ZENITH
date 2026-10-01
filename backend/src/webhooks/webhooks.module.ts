import { CacheModule } from '../cache/cache.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhooksService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';
import { WebhookDeliveryProcessor } from './webhook-delivery.processor';
import { Webhook } from './entities/webhook.entity';
import { WebhookLog } from './entities/webhook-log.entity';
import { MembershipModule } from '../membership/membership.module';
import { CsrfModule } from '../security/csrf';
import { CommonSecurityModule } from '../common/submodules/security.module';

@Module({
  imports: [
    CacheModule,
    TypeOrmModule.forFeature([Webhook, WebhookLog]),
    MembershipModule, // Provides PROJECT_MEMBER_QUERY_TOKEN for authorization (also @Global())
    CsrfModule, // Provides StatefulCsrfGuard for CSRF protection
    CommonSecurityModule, // Provides ENCRYPTION_SERVICE_TOKEN for secret encryption at rest
  ],
  controllers: [WebhooksController],
  providers: [WebhooksService, WebhookDeliveryProcessor],
  exports: [WebhooksService],
})
export class WebhooksModule {}

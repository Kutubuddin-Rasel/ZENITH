import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { AuditLog } from './entities/audit-log.entity';
import { AuditService } from './services/audit.service';
import { AuditController } from './controllers/audit.controller';
import { AuditInterceptor } from './interceptors/audit.interceptor';
import { User } from '../users/entities/user.entity';
// Sprint 2: Import processor and its dependencies
import { AuditLogsWorker } from './audit-logs.worker';
import { ClickHouseClient } from './clickhouse.client';
import { SecurityAlertProcessor } from './security-alerts/security-alerts.processor';
import { REQUIRED_AUDIT_TOKEN } from './interfaces/required-audit.port';
import { PostgresRequiredAuditAdapter } from './adapters/postgres-required-audit.adapter';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog, User]),
    // Queue registration now in CoreQueueModule (global)
  ],
  providers: [
    { provide: REQUIRED_AUDIT_TOKEN, useClass: PostgresRequiredAuditAdapter },
    AuditService,
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    // Sprint 2: Add processor and its dependency
    AuditLogsWorker,
    ClickHouseClient,
    // Sprint 3: Security alert processor (Slack + PagerDuty)
    SecurityAlertProcessor,
  ],
  controllers: [AuditController],
  exports: [AuditService, ClickHouseClient, REQUIRED_AUDIT_TOKEN],
})
export class AuditModule {}

import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';
import { IntegrationType } from '../entities/integration.entity';

export interface SyncJobData {
  integrationId: string;
  type: IntegrationType;
  resource?: string; // e.g., 'repository', 'channel'
  resourceId?: string; // e.g., repo name, channel ID
}

@Processor('integration-sync')
export class IntegrationSyncProcessor extends WorkerHost {
  process(
    _job: Job<SyncJobData>,
  ): Promise<{ success: boolean; timestamp: Date }> {
    // D-19 has not approved a worker identity or durable sensitive-job handoff.
    return Promise.reject(
      new UnrecoverableError(
        'Integration synchronization unavailable pending approved system authority',
      ),
    );
  }
}

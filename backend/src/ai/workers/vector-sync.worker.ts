import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';
import {
  VECTOR_SYNC_QUEUE,
  VectorSyncJobData,
} from '../interfaces/vector-sync-job.interface';

@Processor(VECTOR_SYNC_QUEUE, { concurrency: 3 })
export class VectorSyncWorker extends WorkerHost {
  process(_job: Job<VectorSyncJobData>): Promise<void> {
    // D-19 has not approved a worker actor, population, or audited handoff.
    return Promise.reject(
      new UnrecoverableError(
        'Vector synchronization unavailable pending approved system authority',
      ),
    );
  }
}

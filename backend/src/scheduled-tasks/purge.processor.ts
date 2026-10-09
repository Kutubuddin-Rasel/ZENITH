import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';
import {
  PROJECT_PURGE_QUEUE,
  PurgeJobPayload,
  PurgeResult,
} from './purge.constants';

@Processor(PROJECT_PURGE_QUEUE, { concurrency: 1 })
export class ProjectPurgeProcessor extends WorkerHost {
  process(
    _job: Job<PurgeJobPayload, PurgeResult[], string>,
  ): Promise<PurgeResult[]> {
    // No D-19 grant authorizes global discovery, irreversible purge, or this actor.
    return Promise.reject(
      new UnrecoverableError(
        'Project purge unavailable pending approved system authority',
      ),
    );
  }
}

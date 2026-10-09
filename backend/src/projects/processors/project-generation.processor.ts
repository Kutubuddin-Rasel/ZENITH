import { Processor, WorkerHost } from '@nestjs/bullmq';
import { UnrecoverableError } from 'bullmq';
import { PROJECT_GENERATION_QUEUE } from '../constants/projects.tokens';

@Processor(PROJECT_GENERATION_QUEUE)
export class ProjectGenerationProcessor extends WorkerHost {
  process(): Promise<never> {
    // D-19 has no approved worker grant or durable operation receipt yet.
    return Promise.reject(
      new UnrecoverableError(
        'Project generation worker authority is unavailable',
      ),
    );
  }
}

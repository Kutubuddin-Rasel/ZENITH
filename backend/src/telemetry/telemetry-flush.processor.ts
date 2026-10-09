import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';

@Processor('telemetry-flush')
export class TelemetryFlushProcessor extends WorkerHost {
  process(
    _job: Job<{ date?: string; retentionDays?: number }, void, string>,
  ): Promise<void> {
    // Refuse before rotating or draining Redis; no authorized tenant-population worker exists.
    return Promise.reject(
      new UnrecoverableError(
        'Telemetry flush and pruning unavailable pending approved system authority',
      ),
    );
  }
}

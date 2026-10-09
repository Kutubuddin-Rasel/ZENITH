import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';
import { HeartbeatJobPayload } from './telemetry.service';

@Processor('telemetry')
export class TelemetryProcessor extends WorkerHost {
  process(_job: Job<HeartbeatJobPayload, void, string>): Promise<void> {
    // D-19 has no worker grant; refuse before tenant Redis buffers or issue mutation.
    return Promise.reject(
      new UnrecoverableError(
        'Heartbeat processing unavailable pending approved system authority',
      ),
    );
  }
}

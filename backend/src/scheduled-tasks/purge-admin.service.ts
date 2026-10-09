import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ManualPurgeResponse, PurgeStatusResponse } from './purge.dto';

@Injectable()
export class PurgeAdminService {
  enqueueManualPurge(
    _projectId: string,
    _actorId: string,
  ): Promise<ManualPurgeResponse> {
    return Promise.reject(
      new ServiceUnavailableException(
        'Project purge unavailable pending approved system authority and durable handoff',
      ),
    );
  }
  getJobStatus(_jobId: string): Promise<PurgeStatusResponse> {
    return Promise.reject(
      new ServiceUnavailableException(
        'Purge status unavailable pending approved reader authority',
      ),
    );
  }
}

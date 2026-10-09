import { ForbiddenException, Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class RevisionPruningJob {
  @Cron(CronExpression.EVERY_WEEK, { name: 'revision-pruning' })
  pruneOldRevisions(): Promise<void> {
    // D-19 has not approved global revision deletion or its retention policy.
    return Promise.reject(
      new ForbiddenException(
        'Revision pruning unavailable pending approved system authority',
      ),
    );
  }
}

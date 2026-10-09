import { ForbiddenException, Injectable } from '@nestjs/common';
import type { EntityManager, ObjectLiteral, Repository } from 'typeorm';

@Injectable()
export class UnsafeManagerGate {
  getUnsafeManager<T extends ObjectLiteral>(
    _repository: Repository<T>,
    _reason: string,
  ): EntityManager {
    throw new ForbiddenException(
      'Raw tenant manager access requires an authorized bounded operation',
    );
  }
}

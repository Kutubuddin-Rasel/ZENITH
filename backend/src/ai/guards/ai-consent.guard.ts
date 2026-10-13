import { Injectable, CanActivate } from '@nestjs/common';
import { NotImplementedException } from '@nestjs/common';
import { requireApprovedAi } from '../policy/ai-data-policy';

@Injectable()
export class AIConsentGuard implements CanActivate {
  canActivate(): boolean {
    requireApprovedAi();
    throw new NotImplementedException(
      'AI_UNAVAILABLE: D-14 approval is pending',
    );
  }
}

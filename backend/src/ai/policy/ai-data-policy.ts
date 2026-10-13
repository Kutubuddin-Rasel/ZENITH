import { NotImplementedException } from '@nestjs/common';

// D-14 must approve provider, data and consent policy before any private AI use.
export function requireApprovedAi(): void {
  throw new NotImplementedException(
    'AI_UNAVAILABLE: Provider, data and consent approval is pending (D-14)',
  );
}

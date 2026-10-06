import { SetMetadata } from '@nestjs/common';

// Only handlers that mount ApiKeyGuard may use this credential selection.
export const API_KEY_ROUTE = 'api_key_route';
export const ApiKeyRoute = (): MethodDecorator =>
  SetMetadata(API_KEY_ROUTE, true);

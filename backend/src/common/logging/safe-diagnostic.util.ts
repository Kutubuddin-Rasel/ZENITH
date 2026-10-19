import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

export class PublicValidationException extends BadRequestException {
  constructor(readonly issues: string[]) {
    super(issues);
  }
}

export function validationFailure(
  errors: ValidationError[],
): PublicValidationException {
  const issues: string[] = [];
  const visit = (items: ValidationError[], parent = '') => {
    for (const item of items) {
      const field = /^[\w.-]{1,64}$/.test(item.property)
        ? `${parent}${item.property}`
        : 'field';
      if (item.constraints?.whitelistValidation)
        issues.push('Unsupported request field');
      else if (item.constraints) issues.push(`${field} is invalid`);
      if (item.children?.length) visit(item.children, `${field}.`);
    }
  };
  visit(errors);
  return new PublicValidationException(
    issues.length ? issues : ['Invalid request fields'],
  );
}

const SAFE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  '23503',
  '23505',
  '42501',
  '40001',
  '40P01',
  '57014',
]);

/** Provider/driver errors are untrusted, including their name, message and cause. */
export function safeDiagnostic(error: unknown): {
  code: string;
  status?: number;
} {
  const source =
    error && typeof error === 'object'
      ? (error as Record<string, unknown>)
      : {};
  const code =
    typeof source.code === 'string' && SAFE_CODES.has(source.code)
      ? source.code
      : 'OPERATION_FAILED';
  const status = source.status ?? source.statusCode;
  return typeof status === 'number' &&
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
    ? { code, status }
    : { code };
}

/** Only reviewed constant protocol/product messages may cross a sensitive error boundary. */
export function safePublicMessage(message: unknown, fallback: string): string {
  if (typeof message !== 'string') return fallback;
  const code = /^([A-Z][A-Z0-9_]*_UNAVAILABLE):/.exec(message)?.[1];
  const unavailable: Record<string, string> = {
    FILE_CONTENT_UNAVAILABLE:
      'FILE_CONTENT_UNAVAILABLE: Approved content and scanner policy is required (D-15)',
    BILLING_CALLBACK_UNAVAILABLE:
      'BILLING_CALLBACK_UNAVAILABLE: Approved durable billing acceptance is required',
    PROVIDER_CALLBACK_UNAVAILABLE:
      'PROVIDER_CALLBACK_UNAVAILABLE: Approved event authority and acceptance are required',
    GITHUB_CALLBACK_UNAVAILABLE:
      'GITHUB_CALLBACK_UNAVAILABLE: Approved event authority and durable acceptance are required',
    PRIVATE_DELIVERY_UNAVAILABLE:
      'PRIVATE_DELIVERY_UNAVAILABLE: Recipient authority is not defined',
    COMPLIANCE_UNAVAILABLE:
      'COMPLIANCE_UNAVAILABLE: Compliance criteria have not been approved (D-04)',
    PROJECT_TEMPLATE_CREATION_UNAVAILABLE:
      'PROJECT_TEMPLATE_CREATION_UNAVAILABLE: Template seeding requires one transaction across all participants',
    RESOURCE_VISIBILITY_UNAVAILABLE:
      'RESOURCE_VISIBILITY_UNAVAILABLE: Personnel and team reader policy is not approved',
    SYSTEM_ANALYTICS_UNAVAILABLE:
      'SYSTEM_ANALYTICS_UNAVAILABLE: Organization-wide project authority is not approved',
    AUTOMATION_ACTION_UNAVAILABLE:
      'AUTOMATION_ACTION_UNAVAILABLE: Action execution is not approved (D-05/D-06)',
    WEBHOOK_DISPATCH_UNAVAILABLE:
      'WEBHOOK_DISPATCH_UNAVAILABLE: Background audience authority is not approved',
    NOTIFICATION_DISPATCH_UNAVAILABLE:
      'NOTIFICATION_DISPATCH_UNAVAILABLE: Background authority is not approved',
    AI_UNAVAILABLE: 'AI_UNAVAILABLE: Provider use is not approved',
    RAG_UNAVAILABLE: 'RAG_UNAVAILABLE: Provider use is not approved',
  };
  if (code && unavailable[code]) return unavailable[code];
  const approved = new Set([
    'File content rejected',
    'File scanning unavailable',
    'File storage unavailable',
    'File operation cancelled',
    'Remote attachment delivery unavailable',
    'Invalid file reference',
    'SAML configuration is unavailable',
    'SAML authentication is unavailable',
    'Invalid OAuth callback',
    'Missing code or state parameter',
    'Invalid OAuth state',
    'OAuth authorization code rejected',
    'Invalid OAuth provider response',
    'OAuth provider exchange unavailable',
    'OAuth token refresh unavailable',
    'Invalid request body',
    'Unauthorized',
    'Forbidden',
    'Too Many Requests',
    'Invalid email or password',
    'Invalid credentials',
  ]);
  return approved.has(message) ? message : fallback;
}

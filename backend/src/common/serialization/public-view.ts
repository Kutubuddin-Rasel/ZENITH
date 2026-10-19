import { Exclude, Expose, Transform } from 'class-transformer';

export function publicFields<T extends object, K extends keyof T>(
  value: T,
  fields: readonly K[],
): Pick<T, K> {
  return Object.fromEntries(
    fields.map((field) => [field, value[field]]),
  ) as Pick<T, K>;
}

// Default-deny model serialization also covers an accidentally returned relation.
const PUBLIC_VIEW = Symbol('publicView');

/** Keep the public serializer when an entity is copied with object spread. */
export function initializePublicView(entity: object): void {
  const prototype = Object.getPrototypeOf(entity) as { toJSON: () => unknown };
  Object.defineProperty(entity, PUBLIC_VIEW, {
    value: prototype.toJSON,
    enumerable: true,
    writable: true,
  });
}

export function PublicFields<T extends object>(
  fields: readonly string[],
  projection?: (value: T) => object,
): ClassDecorator {
  return (target) => {
    Exclude({ toPlainOnly: true })(target);
    const prototype = target.prototype as object;
    Object.defineProperty(prototype, PUBLIC_VIEW, { value: true });
    for (const field of fields) {
      Expose()(prototype, field);
      if (projection)
        Transform(
          ({ obj }: { obj: T }): unknown =>
            Reflect.get(projection(obj), field) as unknown,
          { toPlainOnly: true },
        )(prototype, field);
    }
    if (!Object.prototype.hasOwnProperty.call(prototype, 'toJSON')) {
      Object.defineProperty(prototype, 'toJSON', {
        value(this: Record<string, unknown>) {
          return publicFields(this, fields);
        },
      });
    }
  };
}

const STORED_CREDENTIAL_FIELDS = new Set([
  'authconfig',
  'encryptedaccesstoken',
  'encryptedrefreshtoken',
  'passwordhash',
  'hashedrefreshtoken',
  'emailverificationtoken',
  'tokenhash',
  'privatekey',
  'privatecert',
  'recoverytoken',
  'authorization',
  'cookie',
  'setcookie',
  'clientsecret',
  'webhooksecret',
  'xapikey',
]);
const ISSUED_CREDENTIAL_FIELDS = new Set([
  'accesstoken',
  'refreshtoken',
  'apikey',
  'secret',
  'backupcodes',
]);

/** Backstop for plain spreads; owning transports still use allowlist views. */
export function safeStoredOutput(value: unknown, issuance = false): unknown {
  if (Array.isArray(value))
    return value.map((item) => safeStoredOutput(item, issuance));
  if (
    !value ||
    typeof value !== 'object' ||
    value instanceof Date ||
    Buffer.isBuffer(value)
  )
    return value;
  let source: unknown = value;
  if (PUBLIC_VIEW in value) {
    const view: unknown = Reflect.get(value, PUBLIC_VIEW);
    const serialize: unknown =
      typeof view === 'function' ? view : Reflect.get(value, 'toJSON');
    if (typeof serialize !== 'function')
      throw new Error('Public serialization unavailable');
    source = Reflect.apply(serialize, value, []) as unknown;
  }
  const object = source as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [field, item] of Object.entries(object)) {
    const normalized = field.replace(/[_-]/g, '').toLowerCase();
    if (STORED_CREDENTIAL_FIELDS.has(normalized)) continue;
    if (!issuance && ISSUED_CREDENTIAL_FIELDS.has(normalized)) continue;
    if (
      normalized === 'token' &&
      !issuance &&
      ('inviterId' in object || 'invitedById' in object)
    )
      continue;
    result[field] = safeStoredOutput(item, issuance);
  }
  return result;
}

/** A display label never falls back to a private storage key. */
export function safeFileDisplayName(value: unknown): string {
  return typeof value === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9 ._()-]{0,119}$/.test(value)
    ? value
    : 'attachment';
}

/** Bounded file metadata never forwards an opaque object in a declared scalar field. */
export function publicFileFields(
  value: object,
  fields: readonly string[],
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const field of fields) {
    const item: unknown = Reflect.get(value, field);
    if (field === 'id' || field.endsWith('Id'))
      output[field] =
        typeof item === 'string' &&
        /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(item)
          ? item
          : undefined;
    else if (field === 'originalName')
      output[field] = safeFileDisplayName(item);
    else if (field === 'fileSize')
      output[field] =
        (typeof item === 'number' &&
          Number.isSafeInteger(item) &&
          item >= 0 &&
          item <= 50 * 1024 * 1024) ||
        (typeof item === 'string' &&
          /^\d{1,8}$/.test(item) &&
          Number(item) <= 50 * 1024 * 1024)
          ? item
          : undefined;
    else if (field === 'mimeType')
      output[field] =
        typeof item === 'string' &&
        item.length <= 100 &&
        /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(item)
          ? item
          : undefined;
    else if (field === 'createdAt')
      output[field] =
        item instanceof Date && Number.isFinite(item.valueOf())
          ? item
          : undefined;
    else if (field === 'action')
      output[field] =
        item === 'UPLOADED' || item === 'DELETED' ? item : undefined;
  }
  return output;
}

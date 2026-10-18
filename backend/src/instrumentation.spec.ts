import { randomBytes } from 'crypto';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace-node';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { SanitizingExporter } from './instrumentation';

describe('D2 actual telemetry export release', () => {
  it('projects exception events, status, names, links, resource metadata and attributes before export', () => {
    const canary = randomBytes(32).toString('base64url');
    const exported: ReadableSpan[] = [];
    const delegate: SpanExporter = {
      export: (spans, callback) => {
        exported.push(...spans);
        callback({ code: 0 });
      },
      shutdown: () => Promise.resolve(),
    };
    const context = {
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      traceFlags: 1,
    };
    const span = {
      name: canary,
      attributes: {
        'http.route': `/users/verify-email/${canary}`,
        'http.method': 'GET',
        'http.url': canary,
        'db.statement': canary,
        nested: [canary],
      },
      status: { code: 2, message: canary },
      events: [
        {
          name: 'exception',
          time: [0, 0],
          attributes: {
            'exception.message': canary,
            'exception.stacktrace': canary,
          },
        },
      ],
      links: [{ context, attributes: { secret: canary } }],
      resource: resourceFromAttributes({ secret: canary }),
      instrumentationScope: { name: canary },
      spanContext: () => context,
    } as unknown as ReadableSpan;
    new SanitizingExporter(delegate).export([span], () => undefined);
    expect(exported).toHaveLength(1);
    expect(JSON.stringify(exported).includes(canary)).toBe(false);
    expect(exported[0].attributes['http.method']).toBe('GET');
    expect(exported[0].status.code).toBe(2);
    expect(span.name).toBe(canary);
  });
});

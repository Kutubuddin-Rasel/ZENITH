import { createServer, get } from 'http';
import { Writable } from 'stream';
import { once } from 'events';
import { randomBytes } from 'crypto';
import { ClsService } from 'nestjs-cls';
import pinoHttp from 'pino-http';
import { loggingOptions } from './logging.module';

describe('D2 actual registered Pino serialization', () => {
  it('protects code paths, query credentials, headers, cookies and arbitrary error objects at the written log sink', async () => {
    const canary = randomBytes(32).toString('base64url');
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        chunks.push(chunk.toString());
        done();
      },
    });
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const cls = { get: () => 'synthetic-correlation' } as unknown as ClsService;
    const middleware = pinoHttp(loggingOptions(cls).pinoHttp, stream);
    process.env.NODE_ENV = original;
    const server = createServer((req, res) => {
      middleware(req, res);
      req.log.error(
        {
          err: Object.assign(new Error(canary), {
            cause: { headers: { Authorization: canary } },
          }),
        },
        'Provider operation failed',
      );
      res.setHeader('Set-Cookie', `session=${canary}`);
      res.statusCode = 400;
      res.end('rejected');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('Loopback fixture missing');
      await new Promise<void>((resolve, reject) => {
        get(
          {
            host: '127.0.0.1',
            port: address.port,
            path: `/users/verify-email/${canary}?state=${canary}`,
            headers: {
              Authorization: `Bearer ${canary}`,
              Cookie: `session=${canary}`,
              'X-API-Key': canary,
            },
          },
          (response) => {
            response.resume();
            response.on('end', resolve);
          },
        ).on('error', reject);
      });
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks.join('').includes(canary)).toBe(false);
      expect(chunks.join('')).toContain('synthetic-correlation');
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      stream.end();
    }
  });
});

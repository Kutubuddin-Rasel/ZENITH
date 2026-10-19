import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { createApplication } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  fileContentFixture,
  fixtureBytes,
  startFileScanner,
  syntheticFilePolicy,
} from '../harness/file-content-fixture';
import { Attachment } from '../../src/attachments/entities/attachment.entity';

describe('D3 actual disabled scanner policy', () => {
  let app: NestExpressApplication,
    f: Awaited<ReturnType<typeof fileContentFixture>>,
    peer: Awaited<ReturnType<typeof startFileScanner>>;
  beforeAll(async () => {
    peer = await startFileScanner();
    app = await createApplication({
      fileContentPolicy: syntheticFilePolicy,
      fileScanner: { ...peer.config, enabled: false },
    });
    f = await fileContentFixture(app);
  }, 70000);
  afterAll(async () => {
    await closeSetupDatabase(app);
    await app?.close();
    await peer?.close();
  });
  it('rejects actual scanner-disabled intake even with a synthetic content policy', async () => {
    const before = await f.db.getRepository(Attachment).count();
    const response = await request(app.getHttpServer() as App)
      .post(`/projects/${f.a1.id}/attachments`)
      .set('Authorization', `Bearer ${f.tokens.lead}`)
      .attach('file', fixtureBytes, {
        filename: 'fixture.txt',
        contentType: 'text/plain',
      });
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).toContain(
      'File scanning unavailable',
    );
    expect(peer.scans).toHaveLength(0);
    expect(await f.db.getRepository(Attachment).count()).toBe(before);
  });
});

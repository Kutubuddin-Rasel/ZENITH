import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { createApplication } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  fileContentFixture,
  fixtureBytes,
} from '../harness/file-content-fixture';
import { FILE_STORAGE_PROVIDER, IStoragePort } from '../../src/attachments';
import { Attachment } from '../../src/attachments/entities/attachment.entity';
import { User } from '../../src/users/entities/user.entity';

describe('D3 default registered upload policy', () => {
  let app: NestExpressApplication,
    f: Awaited<ReturnType<typeof fileContentFixture>>;
  beforeAll(async () => {
    app = await createApplication();
    f = await fileContentFixture(app);
  }, 70000);
  afterAll(async () => {
    await closeSetupDatabase(app);
    await app?.close();
  });
  it('denies unapproved attachment and avatar uploads before buffering, staging or provider writes', async () => {
    const storage = app.get<IStoragePort>(FILE_STORAGE_PROVIDER),
      write = jest.spyOn(storage, 'upload');
    const before = await f.db.getRepository(Attachment).count(),
      profile = await f.db
        .getRepository(User)
        .findOneByOrFail({ id: f.lead.user.id });
    for (const route of [
      `/projects/${f.a1.id}/attachments`,
      '/users/me/avatar',
    ]) {
      const response = await request(app.getHttpServer() as App)
        .post(route)
        .set('Authorization', `Bearer ${f.tokens.lead}`)
        .attach(route.includes('avatar') ? 'avatar' : 'file', fixtureBytes, {
          filename: 'unapproved.png',
          contentType: 'image/png',
        });
      expect(response.status).toBe(503);
      expect(JSON.stringify(response.body)).toContain(
        'FILE_CONTENT_UNAVAILABLE',
      );
    }
    expect(write).not.toHaveBeenCalled();
    expect(await f.db.getRepository(Attachment).count()).toBe(before);
    expect(
      (await f.db.getRepository(User).findOneByOrFail({ id: f.lead.user.id }))
        .avatarUrl,
    ).toBe(profile.avatarUrl);
    write.mockRestore();
  });
});

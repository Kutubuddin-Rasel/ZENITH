import { createApplication } from '../harness/application';

describe('D2 unavailable credential-key startup in a fresh application context', () => {
  it('rejects unavailable credential key during actual AppModule initialization', async () => {
    const original = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = '';
    try {
      await expect(createApplication()).rejects.toThrow('ENCRYPTION_KEY');
    } finally {
      process.env.ENCRYPTION_KEY = original;
    }
  });
});

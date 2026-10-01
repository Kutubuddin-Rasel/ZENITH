import { fixtureUrl } from '../../../test/harness/dependencies';

describe('Isolated fixture admission', () => {
  const previous = {
    db: process.env.TEST_DATABASE_URL,
    redis: process.env.TEST_REDIS_URL,
  };
  afterEach(() => {
    if (previous.db === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = previous.db;
    if (previous.redis === undefined) delete process.env.TEST_REDIS_URL;
    else process.env.TEST_REDIS_URL = previous.redis;
  });
  it('requires an explicit PostgreSQL target', () => {
    delete process.env.TEST_DATABASE_URL;
    expect(() => fixtureUrl('TEST_DATABASE_URL')).toThrow(
      'TEST_DATABASE_URL is required',
    );
  });
  it('requires an explicit Redis target', () => {
    delete process.env.TEST_REDIS_URL;
    expect(() => fixtureUrl('TEST_REDIS_URL')).toThrow(
      'TEST_REDIS_URL is required',
    );
  });
  it('refuses remote database targets', () => {
    process.env.TEST_DATABASE_URL =
      'postgresql://synthetic:synthetic@example.invalid/zenith_test_a3';
    expect(() => fixtureUrl('TEST_DATABASE_URL')).toThrow(
      'loopback isolated fixture',
    );
  });
  it('refuses a developer/default database', () => {
    process.env.TEST_DATABASE_URL =
      'postgresql://synthetic:synthetic@127.0.0.1/zenith';
    expect(() => fixtureUrl('TEST_DATABASE_URL')).toThrow(
      'disposable zenith_test_',
    );
  });
  it('accepts an explicitly isolated fixture URL', () => {
    process.env.TEST_DATABASE_URL =
      'postgresql://synthetic:synthetic@127.0.0.1:55439/zenith_test_a3';
    expect(fixtureUrl('TEST_DATABASE_URL').pathname).toBe('/zenith_test_a3');
  });
});

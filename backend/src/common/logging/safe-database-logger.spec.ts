import { SafeDatabaseLogger } from './safe-database-logger';
import { randomBytes } from 'crypto';

describe('D2 enabled database diagnostic logging', () => {
  it('does not emit SQL parameters, statements or raw driver errors when logging is enabled', () => {
    const canary = randomBytes(32).toString('base64url'),
      output: unknown[] = [];
    const spies = [
      jest.spyOn(console, 'log'),
      jest.spyOn(console, 'warn'),
      jest.spyOn(console, 'error'),
    ];
    for (const spy of spies)
      spy.mockImplementation((...args: unknown[]) => {
        output.push(args);
      });
    try {
      const logger = new SafeDatabaseLogger(true);
      logger.logQuery(`SELECT '${canary}'`, [canary]);
      logger.logQueryError(new Error(canary), `INSERT '${canary}'`, [canary]);
      logger.logQuerySlow(2000, `SELECT '${canary}'`, [canary]);
      expect(JSON.stringify(output).includes(canary)).toBe(false);
      expect(JSON.stringify(output)).toContain('DATABASE_QUERY_FAILED');
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });
});

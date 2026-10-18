import { SimpleConsoleLogger } from 'typeorm';

/** Logging switches never authorize recording SQL text, parameters or driver errors. */
export class SafeDatabaseLogger extends SimpleConsoleLogger {
  override logQuery(_query: string, _parameters?: unknown[]): void {}
  override logQueryError(
    _error: string | Error,
    _query: string,
    _parameters?: unknown[],
  ): void {
    super.logQueryError('DATABASE_QUERY_FAILED', '[SQL suppressed]');
  }
  override logQuerySlow(
    time: number,
    _query: string,
    _parameters?: unknown[],
  ): void {
    super.logQuerySlow(time, '[SQL suppressed]');
  }
}

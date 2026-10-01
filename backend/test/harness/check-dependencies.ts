import { requirePostgres, requireRedis } from './dependencies';

async function check() {
  const dependency = process.argv[2];
  if (!dependency || dependency === 'postgres') await requirePostgres(false);
  if (!dependency || dependency === 'redis') await requireRedis();
  if (dependency && !['postgres', 'redis'].includes(dependency))
    throw new Error('Expected postgres or redis');
  console.log(
    'Isolated dependency availability PASS; this is not migrated integration certification.',
  );
}
void check().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Dependency setup failed',
  );
  process.exitCode = 1;
});

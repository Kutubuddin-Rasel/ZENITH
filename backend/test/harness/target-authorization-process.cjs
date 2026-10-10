require('ts-node/register');
require('tsconfig-paths/register');
const { createApplication, withTenantScope } = require('./application');
const {
  TargetAuthorizationService,
} = require('../../src/core/auth/authorization/target-authorization.service');
const { DataSource } = require('typeorm');

(async () => {
  const input = JSON.parse(process.env.ZENITH_C3_SUBJECT);
  const app = await createApplication();
  try {
    let outcome;
    try {
      await withTenantScope(app, input.actor, () =>
        app
          .get(TargetAuthorizationService)
          .authorize('projects:settings', [
            { kind: 'project', id: input.projectId },
          ]),
      );
      outcome = 200;
    } catch (error) {
      if (typeof error.getStatus !== 'function') throw error;
      outcome = error.getStatus();
    }
    const [identity] = await app
      .get(DataSource)
      .query('SELECT current_user role');
    process.stdout.write(
      `C3_RESULT ${JSON.stringify({ outcome, role: identity.role })}\n`,
    );
    if (outcome !== 403 || identity.role !== 'zenith_c2_app')
      process.exitCode = 1;
  } finally {
    await app.close();
  }
})().catch((error) => {
  process.stderr.write(String(error.stack) + '\n');
  process.exitCode = 1;
});

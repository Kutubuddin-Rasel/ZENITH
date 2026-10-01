const { TestEnvironment } = require('jest-environment-node');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');

// Circus dispatches test_fn_start even after hook failure; count only runnable bodies.
module.exports = class extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    this.path = context.testPath;
    this.bodies = [];
  }
  handleTestEvent(event) {
    if (event.name === 'test_fn_start' && !event.test.errors.length)
      this.bodies.push(event.test.name);
  }
  async teardown() {
    if (process.env.ZENITH_TEST_EXECUTION_DIR) {
      writeFileSync(
        join(
          process.env.ZENITH_TEST_EXECUTION_DIR,
          createHash('sha256').update(this.path).digest('hex') + '.json',
        ),
        JSON.stringify({ path: this.path, bodies: this.bodies }),
      );
    }
    await super.teardown();
  }
};

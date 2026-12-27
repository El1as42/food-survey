import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Fixed values, so the tests don't depend on a local .dev.vars.
        bindings: { ORGA_SECRET: 'only-for-the-tests-0123456789', TEST_MIGRATIONS: await readD1Migrations('migrations') },
      },
    })),
  ],
  test: { include: ['test/**/*.test.ts'], setupFiles: ['test/setup.ts'] },
});

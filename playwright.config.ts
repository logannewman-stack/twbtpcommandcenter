import { defineConfig, devices } from "@playwright/test";

// End to end tests run against a production build on port 3100, with its own database
// (owners_lounge_test) reset and filled with the sample women before the server starts.
const PORT = 3100;
const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://lounge:lounge@localhost:5432/owners_lounge_test";
process.env.TEST_DATABASE_URL = TEST_DB;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 390, height: 844 },
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
  },
  webServer: {
    command: `npm run db:reset && npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/lounge/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: TEST_DB,
      APP_URL: `http://localhost:${PORT}`,
      APP_SECRET: "e2e-only-secret-0123456789abcdef",
      EMAIL_PROVIDER: "console",
      STORAGE_PROVIDER: "local",
      ADMIN_EMAIL: "leah@example.com, Sam Team <sam.team@example.org>",
      PREVIEW_PASS: "e2e-only-preview-pass-0123456789",
      LOUNGE_TODAY: "",
      CRON_SECRET: "e2e-cron",
    },
  },
});

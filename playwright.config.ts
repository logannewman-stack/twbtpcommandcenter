import { defineConfig, devices } from "@playwright/test";
import { SAMPLE_MEMBER_LIST_SETTING } from "./tests/fixtures/member-list";

// End to end tests run against a production build on port 3100, with its own database
// (owners_lounge_test) reset and filled with the sample women before the server starts.
// The same build also runs on port 3101 as the open preview (no database, no sign in), the way
// the live site runs until a database is connected.
const PORT = 3100;
const PREVIEW_PORT = 3101;
// A second preview server, as the live site can run several: a link made by one must open on the other.
const PREVIEW_PORT_2 = 3102;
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
  webServer: [
    {
      command: `npm run db:reset && npm run preview:snapshot && npx next build && npx next start -p ${PORT}`,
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
        STRIPE_WEBHOOK_SECRET: "whsec_e2e_only",
        ASSESSMENT_WEBHOOK_SECRET: "e2e-assessment-secret",
        // As set in Vercel: the deploy brings these women in once (see tests/e2e/import.spec.ts).
        MEMBER_LIST: SAMPLE_MEMBER_LIST_SETTING,
      },
    },
    {
      // Starts after the first server, so it uses the build that one made.
      command: `npx next start -p ${PREVIEW_PORT}`,
      url: `http://localhost:${PREVIEW_PORT}/lounge/privacy`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        LOUNGE_DEMO: "on",
        APP_URL: `http://localhost:${PREVIEW_PORT}`,
        APP_SECRET: "",
        // Real admin addresses must never reach the preview's sample database.
        ADMIN_EMAIL: "someone.real@example.org",
        LOUNGE_TODAY: "",
        // Set as they will be on the live site before its database is connected: the preview still refuses real data.
        CRON_SECRET: "e2e-cron",
        STRIPE_WEBHOOK_SECRET: "whsec_e2e_only",
        ASSESSMENT_WEBHOOK_SECRET: "e2e-assessment-secret",
      },
    },
    {
      command: `npx next start -p ${PREVIEW_PORT_2}`,
      url: `http://localhost:${PREVIEW_PORT_2}/lounge/privacy`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        LOUNGE_DEMO: "on",
        APP_URL: `http://localhost:${PREVIEW_PORT_2}`,
        APP_SECRET: "",
        ADMIN_EMAIL: "someone.real@example.org",
        LOUNGE_TODAY: "",
      },
    },
  ],
});

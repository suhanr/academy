import os from "node:os";
import path from "node:path";
import { config } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

// Same test database as the unit tests (see .env.test, gitignored). In CI there is no file and
// DATABASE_URL comes from the job environment; dotenv never overrides an existing variable.
config({ path: ".env.test", quiet: true });

// Fixed port; override with E2E_PORT when something else already listens on 3100.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;
// Lesson videos of the e2e run (the learning spec reads the same folder through the server).
const VIDEO_DIR = process.env.E2E_VIDEO_DIR ?? path.join(os.tmpdir(), "academy-e2e-videos");

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  // One shared database and one server: the scenarios run in order, one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
    // Stable English UI text: the default language is Bangla.
    storageState: {
      cookies: [
        {
          name: "academy_lang",
          value: "en",
          domain: "localhost",
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Locally the browser is pre-installed; in CI this is unset and Playwright's own Chromium is used.
        launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
      },
    },
  ],
  webServer: {
    // A production build, exactly what is deployed. The build needs the same variables as the server.
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      NODE_ENV: "production",
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      APP_URL: BASE_URL,
      MAIL_TRANSPORT: "console",
      ALLOW_CONSOLE_MAIL: "1",
      MAIL_FROM: process.env.MAIL_FROM ?? "Academy <no-reply@example.com>",
      VIDEO_DIR,
      DEMO_SEED: "0",
    },
  },
});

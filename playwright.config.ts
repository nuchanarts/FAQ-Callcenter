import { defineConfig, devices } from "@playwright/test";
import { E2E_ENV } from "./e2e/env";

const PORT = 3100;
const NO_DB_PORT = 3101;
const env = {
  SESSION_SECRET: E2E_ENV.SESSION_SECRET,
  ALLOW_DEMO_ADMINS: E2E_ENV.ALLOW_DEMO_ADMINS,
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], permissions: ["clipboard-read", "clipboard-write"] },
      testIgnore: /no-database/,
    },
    {
      name: "mobile-360",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 360, height: 740 },
        permissions: ["clipboard-read", "clipboard-write"],
      },
      testMatch: /viewer-search|report|guide|admin|layout|share-and-history|image-search/,
    },
    {
      name: "no-database",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `http://localhost:${NO_DB_PORT}`,
        permissions: ["clipboard-read", "clipboard-write"],
      },
      testMatch: /no-database/,
    },
  ],
  webServer: [
    {
      command: `npx next start -p ${PORT}`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
      env: { ...env, DATA_BACKEND: "memory" },
      timeout: 120_000,
    },
    {
      command: `npx next start -p ${NO_DB_PORT}`,
      port: NO_DB_PORT,
      reuseExistingServer: !process.env.CI,
      env: { ...env, DATA_BACKEND: "failing" },
      timeout: 120_000,
    },
  ],
});

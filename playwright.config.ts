import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

loadEnvConfig(process.cwd());

const iPhone = { ...devices["iPhone 13"], defaultBrowserType: "chromium" as const, channel: "chrome" };
const desktop = { ...devices["Desktop Chrome"], channel: "chrome" };
const clientEmail = process.env.E2E_CLERK_USER_EMAIL;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  globalSetup: clientEmail ? "./e2e/global.setup.ts" : undefined,
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "guest",
      testMatch: /guest\.spec\.ts/,
      use: desktop,
    },
    {
      name: "guest-mobile",
      testMatch: /guest\.spec\.ts/,
      use: iPhone,
    },
    ...(clientEmail
      ? [
          {
            name: "setup",
            testMatch: /auth\.setup\.ts/,
          },
          {
            name: "client",
            testMatch: /portal\.spec\.ts/,
            dependencies: ["setup"],
            use: {
              ...desktop,
              storageState: "e2e/.auth/client.json",
            },
          },
          {
            name: "client-mobile",
            testMatch: /portal\.spec\.ts/,
            dependencies: ["setup"],
            use: {
              ...iPhone,
              storageState: "e2e/.auth/client.json",
            },
          },
        ]
      : []),
  ],
});

import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

loadEnvConfig(process.cwd());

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
      use: { ...devices["Desktop Chrome"] },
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
              ...devices["Desktop Chrome"],
              storageState: "e2e/.auth/client.json",
            },
          },
        ]
      : []),
  ],
});

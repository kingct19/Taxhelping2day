import { mkdirSync } from "node:fs";
import { clerk } from "@clerk/testing/playwright";
import { test as setup } from "@playwright/test";

setup("sign in as the portal client", async ({ page }) => {
  const email = process.env.E2E_CLERK_USER_EMAIL;
  if (!email) throw new Error("E2E_CLERK_USER_EMAIL is required");
  mkdirSync("e2e/.auth", { recursive: true });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email });
  await page.goto("/portal");
  await page.context().storageState({ path: "e2e/.auth/client.json" });
});

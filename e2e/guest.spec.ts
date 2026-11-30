import { expect, test } from "@playwright/test";

test("portal redirects guests to sign-in", async ({ page }) => {
  await page.goto("/portal");
  await expect(page).toHaveURL(/sign-in/);
});

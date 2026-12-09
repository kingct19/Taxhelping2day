import { expect, test } from "@playwright/test";
import { expectNoPageOverflow } from "./overflow";

test("portal redirects guests to sign-in", async ({ page }) => {
  await page.goto("/portal");
  await expect(page).toHaveURL(/sign-in/);
});

test("sign-in fits the screen", async ({ page }) => {
  await page.goto("/sign-in");
  const email = page.getByLabel("Email address*");
  await expect(email).toBeVisible();
  const width = page.viewportSize()?.width ?? 1280;
  if (width < 1024) {
    await expect.poll(() => email.evaluate((element) => getComputedStyle(element).fontSize)).toBe("16px");
  }
  await expectNoPageOverflow(page);
});

test("sign-up fits the screen", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "You're invited" })).toBeVisible();
  await expectNoPageOverflow(page);
});

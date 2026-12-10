import { expect, test } from "@playwright/test";
import { expectNoPageOverflow } from "./overflow";

test("home shows the client portal and its sections", async ({ page }) => {
  await page.goto("/portal");
  await expect(page).toHaveURL(/\/portal\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const messages = page.getByRole("link", { name: "Messages" }).first();
  if (!(await messages.isVisible())) await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("link", { name: "Returns/Services" }).first()).toBeVisible();
  await expect(messages).toBeVisible();
  await expect(page.getByRole("link", { name: "Documents" }).first()).toBeVisible();
});

test("documents shows returns, or the empty list", async ({ page }) => {
  await page.goto("/portal/documents");
  await expect(page.getByRole("heading", { name: "Returns/Services" })).toBeVisible();
  const empty = page.getByText("You have no open returns. File a new return to start the intake forms.");
  if (await empty.isVisible()) {
    await expect(empty).toBeVisible();
    return;
  }
  const intake = page.getByRole("heading", { name: "Intake forms" });
  if (await intake.isVisible()) {
    await expect(intake).toBeVisible();
    return;
  }
  await page.getByRole("tab", { name: /Need files/ }).click();
  await page.getByRole("tab", { name: /Under review/ }).click();
  await page.getByRole("tab", { name: /Complete/ }).click();
  await expect(page.getByRole("tab", { name: /Complete/ })).toHaveAttribute("aria-selected", "true");
});

test("messages shows the composer", async ({ page }) => {
  await page.goto("/portal/messages");
  await expect(page.getByPlaceholder("Write a reply…")).toBeVisible();
});

test("portal pages fit the screen", async ({ page }) => {
  for (const path of ["/portal", "/portal/documents", "/portal/messages", "/portal/signatures", "/portal/profile", "/portal/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(path.replaceAll("/", "\\/")));
    await expectNoPageOverflow(page);
  }
});

test("documents folder shows signed forms, or an empty list", async ({ page }) => {
  await page.goto("/portal/signatures");
  await expect(page.getByRole("heading", { name: "Documents" })).toBeVisible();
  const empty = page.getByText("No signed forms yet");
  if (await empty.isVisible()) {
    await expect(empty).toBeVisible();
    return;
  }
  await expect(page.getByRole("heading", { name: "Folders" })).toBeVisible();
  const download = page.getByRole("button", { name: "Download" });
  const sign = page.getByRole("button", { name: "Review and sign" });
  expect((await download.count()) + (await sign.count())).toBeGreaterThan(0);
});

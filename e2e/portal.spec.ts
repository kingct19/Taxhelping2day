import { expect, test } from "@playwright/test";

test("home shows the client portal and its sections", async ({ page }) => {
  await page.goto("/portal");
  await expect(page).toHaveURL(/\/portal\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Returns" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Messages" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Signatures" }).first()).toBeVisible();
});

test("documents shows returns, or the empty list", async ({ page }) => {
  await page.goto("/portal/documents");
  await expect(page.getByRole("heading", { name: "Returns" })).toBeVisible();
  const empty = page.getByText("You have no open returns. File a new return to start a document list.");
  if (await empty.isVisible()) {
    await expect(empty).toBeVisible();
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

test("signatures shows an empty board or a signing section", async ({ page }) => {
  await page.goto("/portal/signatures");
  await expect(page.getByRole("heading", { name: "Signatures" })).toBeVisible();
  const empty = page.getByText("Nothing to sign yet");
  const ready = page.getByRole("heading", { name: "Ready to sign" });
  const awaiting = page.getByRole("heading", { name: "Awaiting preparation" });
  const completed = page.getByRole("heading", { name: "Completed" });
  if (await empty.isVisible()) {
    await expect(ready).toHaveCount(0);
    await expect(awaiting).toHaveCount(0);
    await expect(completed).toHaveCount(0);
    return;
  }
  const shown = (await ready.count()) + (await awaiting.count()) + (await completed.count());
  expect(shown).toBeGreaterThan(0);
});

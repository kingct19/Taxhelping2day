import { expect, test, type Page } from "@playwright/test";

async function openNav(page: Page, name: string) {
  const link = page.getByRole("link", { name }).first();
  if (!(await link.isVisible())) await page.getByRole("button", { name: "Menu" }).click();
  await link.click();
}

test("a client moves through the portal: home, returns, a message, and settings", async ({ page }) => {
  await page.goto("/portal");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);

  const waiting = page.locator("div").filter({ has: page.getByText("Waiting on you", { exact: true }) }).filter({ has: page.getByText("Forms and documents") }).last();
  await expect(waiting).toBeVisible();
  const total = Number((await waiting.locator("p.text-3xl").innerText()).replace(/,/g, ""));
  const counts = await waiting.locator("li span.tabular-nums").allInnerTexts();
  expect(counts.reduce((sum, value) => sum + Number(value.replace(/,/g, "")), 0)).toBe(total);

  await openNav(page, "Returns/Services");
  await expect(page).toHaveURL(/\/portal\/documents/);
  await expect(page.getByRole("heading", { name: "Returns/Services" })).toBeVisible();

  await openNav(page, "Messages");
  await expect(page).toHaveURL(/\/portal\/messages/);
  const note = `Journey check ${Date.now()}`;
  const composer = page.getByPlaceholder("Write a reply…");
  await composer.fill(note);
  await page.getByRole("button", { name: /^Send/ }).click();
  await expect(page.getByText(note)).toBeVisible();

  await page.goto("/portal/settings");
  await expect(page.getByText("Ask the firm if your email needs to change.")).toBeVisible();
});

test("a client cannot open the staff desk", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/portal/);
  await page.goto("/returns");
  await expect(page).not.toHaveURL(/\/returns$/);
});

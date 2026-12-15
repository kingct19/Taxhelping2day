import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "";
const staffEmail = process.env.E2E_STAFF_EMAIL ?? "";
const returnPath = process.env.E2E_STAFF_RETURN_PATH ?? "";

async function signedIn(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email });
  return page;
}

async function setDocuments(admin: Page, on: boolean) {
  await admin.goto("/settings/security?tab=access");
  const documents = admin.getByRole("row").filter({ hasText: staffEmail }).getByRole("switch").first();
  if ((await documents.getAttribute("aria-checked")) !== String(on)) {
    await documents.click();
    await admin.getByRole("button", { name: "Save access" }).click();
    await expect(admin.getByText("Saved. Staff see only the areas turned on for them.")).toBeVisible();
  }
}

test("a Staff teammate sees documents only after an admin turns them on", async ({ browser }) => {
  const admin = await signedIn(browser, adminEmail);
  await setDocuments(admin, false);

  const staff = await signedIn(browser, staffEmail);
  await staff.goto(`${returnPath}?tab=documents`);
  await expect(staff.getByText("Ask an owner or admin for access to documents.").filter({ visible: true })).toBeVisible();

  await setDocuments(admin, true);
  await staff.reload();
  await expect(staff.getByText("Ask an owner or admin for access to documents.")).toHaveCount(0);
});

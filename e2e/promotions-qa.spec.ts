import { test, expect, type Page } from "@playwright/test";

// Required env (set on your machine, never committed):
//   E2E_SELLER_EMAIL, E2E_SELLER_PASSWORD      seller account (active seller, has at least one product)
//   E2E_CUSTOMER_EMAIL, E2E_CUSTOMER_PASSWORD  customer account (asks the question)
//   E2E_PRODUCT_SLUG                           slug of an active product owned by the seller
// Optional:
//   E2E_OWNER_STORAGE_STATE   path to a Playwright storage state file saved after YOU log in as owner (2FA cannot be automated)

const env = process.env;
// Set once in beforeAll so all tests in this run share the same unique text.
let title = "";
let question = "";
let answer = "";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/account/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/account/login"), { timeout: 30_000 });
}

test.describe("seller promotions, owner approval, product questions", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(() => {
    const stamp = Date.now();
    title = `E2E Promo ${stamp}`;
    question = `E2E question ${stamp}: is this in stock?`;
    answer = `E2E answer ${stamp}: yes, ships in 2 days.`;
  });

  test.skip(!env.E2E_SELLER_EMAIL || !env.E2E_SELLER_PASSWORD, "Set E2E_SELLER_EMAIL and E2E_SELLER_PASSWORD");

  test("seller submits a promotion for approval", async ({ page }) => {
    await signIn(page, env.E2E_SELLER_EMAIL!, env.E2E_SELLER_PASSWORD!);
    await page.goto("/seller/promotions");
    const form = page.getByRole("form", { name: "Create promotion" });
    await form.locator('input[name="title"]').fill(title);
    await form.locator('select[name="type"]').selectOption("PERCENT_OFF");
    await form.locator('input[name="value"]').fill("10");
    await form.locator('fieldset input[type="checkbox"]').first().check();
    await form.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByRole("status")).toHaveText("Promotion sent for owner approval.");
    await expect(page.getByRole("region", { name: "Your promotions" })).toContainText(title);
    await expect(page.getByRole("region", { name: "Your promotions" })).toContainText("pending approval");
  });

  test("owner approves the promotion", async ({ browser }) => {
    test.skip(!env.E2E_OWNER_STORAGE_STATE, "Set E2E_OWNER_STORAGE_STATE after you log in as owner yourself");
    const context = await browser.newContext({ storageState: env.E2E_OWNER_STORAGE_STATE });
    const page = await context.newPage();
    await page.goto("/admin/promotions");
    const row = page.locator("li", { hasText: title });
    await row.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved.");
    await expect(page.getByRole("region", { name: "Recently reviewed" })).toContainText(title);
    await context.close();
  });

  test("customer asks, seller answers, answer is public", async ({ browser }) => {
    test.skip(!env.E2E_CUSTOMER_EMAIL || !env.E2E_CUSTOMER_PASSWORD || !env.E2E_PRODUCT_SLUG, "Set E2E_CUSTOMER_*, E2E_PRODUCT_SLUG");

    const customer = await browser.newContext();
    const cpage = await customer.newPage();
    await signIn(cpage, env.E2E_CUSTOMER_EMAIL!, env.E2E_CUSTOMER_PASSWORD!);
    await cpage.goto(`/products/${env.E2E_PRODUCT_SLUG}`);
    const askForm = cpage.locator("form", { hasText: "Ask the seller" });
    await askForm.locator("textarea").fill(question);
    await askForm.getByRole("button", { name: "Send question" }).click();
    await expect(cpage.getByRole("status").filter({ hasText: "sent to the seller" })).toBeVisible();
    await customer.close();

    const seller = await browser.newContext();
    const spage = await seller.newPage();
    await signIn(spage, env.E2E_SELLER_EMAIL!, env.E2E_SELLER_PASSWORD!);
    await spage.goto("/seller/questions");
    const card = spage.locator("article", { hasText: question });
    await expect(card).toBeVisible();
    await card.locator("textarea[name=answer]").fill(answer);
    await card.getByRole("button", { name: "Post answer" }).click();
    await expect(spage.locator("article", { hasText: question })).toContainText(answer);
    await seller.close();

    const anon = await browser.newContext();
    const apage = await anon.newPage();
    await apage.goto(`/products/${env.E2E_PRODUCT_SLUG}`);
    await expect(apage.getByText(answer)).toBeVisible({ timeout: 20_000 });
    await anon.close();
  });
});

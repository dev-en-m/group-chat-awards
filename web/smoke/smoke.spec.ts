import { expect, test } from "@playwright/test";

const API = process.env.SMOKE_API ?? "http://localhost:8080";
const widths = [1440, 390];

for (const width of widths) {
  test.describe(`at ${width} pixels`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const path of ["/", "/upload", "/paywall", "/overview"]) {
      test(`${path} has no sideways scroll`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }

    test("the sample chat reaches the first award card", async ({ page }) => {
      await page.goto("/");
      await page
        .getByRole("link", { name: /try a sample chat/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/upload/);
      await page
        .getByText("The envelope, please")
        .first()
        .click({ timeout: 30_000 });
      await expect(page).toHaveURL(/\/awards/);
      await expect(
        page.getByText("The year in numbers").locator("visible=true").first(),
      ).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}

test("a wrong file type is refused with a friendly message", async ({
  page,
}) => {
  await page.goto("/upload");
  await page.locator('input[type="file"]').setInputFiles({
    name: "notes.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });
  await expect(page.getByText(/\.pdf|zip|txt/i).first()).toBeVisible();
});

test("an unknown share link says it was removed or has expired", async ({
  page,
  request,
}) => {
  const health = await request.get(`${API}/healthz`).catch(() => null);
  test.skip(!health?.ok(), "the API is not running");
  await page.goto("/s/does-not-exist");
  await expect(
    page.getByText("This link was removed or has expired"),
  ).toBeVisible();
});

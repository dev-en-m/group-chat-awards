import { gunzipSync } from "node:zlib";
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

const cors = (origin: string) => ({
  "access-control-allow-origin": origin,
  "access-control-allow-credentials": "true",
});

async function mockApi(page: import("@playwright/test").Page, signedIn: boolean) {
  const origin = new URL(page.url() === "about:blank" ? "http://localhost:3000" : page.url()).origin;
  await page.route(`${API}/v1/**`, (route) => {
    const headers = { ...cors(process.env.SMOKE_URL ?? origin), "content-type": "application/json" };
    const url = route.request().url();
    if (url.endsWith("/v1/me"))
      return signedIn
        ? route.fulfill({ status: 200, headers, body: JSON.stringify({ id: "u1", email: "me@example.com" }) })
        : route.fulfill({ status: 401, headers, body: JSON.stringify({ error: "sign in" }) });
    return route.fulfill({ status: 200, headers, body: JSON.stringify({ reports: [] }) });
  });
}

test.describe("navigation", () => {
  test("a signed-in user can reach the reports from any page", async ({ page }) => {
    await mockApi(page, true);
    for (const path of ["/", "/upload"]) {
      await page.goto(path);
      await expect(page.getByRole("link", { name: "My reports" })).toBeVisible();
      await expect(page.getByRole("link", { name: "New report" })).toBeVisible();
      await expect(page.getByText("me@example.com")).toBeVisible();
      await expect(page.getByRole("link", { name: /home/i })).toHaveAttribute("href", "/overview");
    }
    await page.getByRole("link", { name: /home/i }).click();
    await expect(page).toHaveURL(/\/overview/);
    await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();
  });

  test("a signed-out visitor keeps the landing page and the sign-in link", async ({ page }) => {
    await mockApi(page, false);
    await page.goto("/");
    await expect(page.getByRole("link", { name: /home/i })).toHaveAttribute("href", "/");
    await expect(page.getByRole("link", { name: /already paid/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "My reports" })).toHaveCount(0);
  });

  test("the signed-in header does not scroll sideways on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await mockApi(page, true);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "My reports" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test("analytics never sends a share code or the name map", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (/_vercel\/insights|va\.vercel-scripts\.com/.test(r.url())) sent.push(r.url() + (r.postData() ?? ""));
  });
  await page.goto("/s/Ab3dEfGh?x=1#eyJNZW1iZXIgQSI6IlJvaGFuIn0");
  await page.waitForLoadState("networkidle");
  for (const text of sent) {
    expect(text).not.toContain("Ab3dEfGh");
    expect(text).not.toContain("eyJNZW1iZXIgQSI6IlJvaGFuIn0");
    expect(text).not.toContain("x=1");
  }
});

test.describe("posthog events", () => {
  test.skip(!process.env.SMOKE_POSTHOG, "start the app with a fake NEXT_PUBLIC_POSTHOG_KEY and NEXT_PUBLIC_POSTHOG_HOST=http://localhost:9999, then set SMOKE_POSTHOG=1");

  type Captured = { event: string; properties: Record<string, unknown> };

  function decode(buf: Buffer): Captured[] {
    let text: string;
    try {
      text = gunzipSync(buf).toString();
    } catch {
      text = buf.toString();
    }
    if (text.startsWith("data=")) text = Buffer.from(decodeURIComponent(text.slice(5)), "base64").toString();
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : parsed.batch ?? [parsed];
  }

  test("a sample journey sends clean events and never a name", async ({ page, request }) => {
    const events: Captured[] = [];
    await page.route("http://localhost:9999/**", async (route) => {
      const buf = route.request().postDataBuffer();
      if (buf) {
        try {
          events.push(...decode(buf));
        } catch {}
      }
      await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "{}" });
    });
    await mockApi(page, true);
    await page.goto("/");
    await page.getByRole("link", { name: /try a sample chat/i }).first().click();
    await page.getByText("The envelope, please").first().click({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/awards/);
    for (let i = 0; i < 20; i++) {
      if (await page.getByText("That was the free part").locator("visible=true").count()) break;
      await page.keyboard.press("ArrowRight");
    }
    await page.getByRole("link", { name: /unlock all awards/i }).locator("visible=true").first().click();
    await expect(page).toHaveURL(/\/paywall/);
    await page.waitForTimeout(4000);
    await page.goto("/s/Ab3dEfGh?x=1#eyJNZW1iZXIgQSI6IlJvaGFuIn0");
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await page.waitForTimeout(3000);

    const names = events.map((e) => e.event);
    for (const expected of ["landing_viewed", "sample_started", "parse_succeeded", "free_awards_completed", "paywall_viewed", "signed_in", "$identify"])
      expect(names, `missing ${expected}; got ${names.join(", ")}`).toContain(expected);

    const text = JSON.stringify(events);
    const sample = await (await request.get("/sample/goa-trip-gang.txt")).text();
    const authors = new Set([...sample.matchAll(/\] ([^:\n]{1,40}): /g)].map((m) => m[1]));
    for (const name of authors) expect(text, `the name ${name} leaked`).not.toContain(name);
    expect(text).not.toContain("Ab3dEfGh");
    expect(text).not.toContain("eyJNZW1iZXIgQSI6IlJvaGFuIn0");
    expect(text).not.toContain("x=1");
    expect(text).not.toMatch(/"\$(current_url|referrer|pathname)":"[^"]*#/);
  });
});

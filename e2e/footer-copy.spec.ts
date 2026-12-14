import { test, expect, type Page } from "@playwright/test";

const PHONE = "585-210-2021";
const EMAIL = "contact@americanseekersacademy.com";
const EM_DASH = "\u2014";

const PROGRAM_LINES = [
  "Macaronis, ages 6 months to 3 years",
  "Yankee Doodle, ages 4 to 5",
  "Tycoons, grades 1 to 2",
  "Seekers, grades 3 to 4",
  "Pioneers & Patriots, grades 5 to 12",
];

async function stubNoise(page: Page) {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.includes("/api/analytics/pageview")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{\"success\":true}",
      });
    }
    if (
      url.includes("googletagmanager.com") ||
      url.includes("google-analytics.com") ||
      url.includes("givebutter.com") ||
      url.includes("replit.com")
    ) {
      return route.abort();
    }
    return route.continue();
  });
}

async function assertFooterCopy(page: Page) {
  const footer = page.locator("footer#contact");
  await expect(footer).toBeVisible();

  const raw = await footer.innerText();
  const normalized = raw.replace(/\s+/g, " ").trim();
  const compact = raw.replace(/\s+/g, "");
  const lower = normalized.toLowerCase();

  expect(lower).not.toContain("homeschool family");
  expect(lower).not.toContain("homeschool families");
  expect(raw).not.toContain("(");
  expect(raw).not.toContain(")");
  expect(raw).not.toContain(EM_DASH);
  expect(lower).not.toMatch(/\bschool\b/);
  expect(lower).not.toMatch(/\bchristian\b/);

  expect(normalized).toContain(
    "Created by a family for other parents who want more for their children's education.",
  );
  for (const line of PROGRAM_LINES) {
    expect(normalized).toContain(line);
  }
  expect(normalized).toContain(PHONE);
  expect(compact).toContain(EMAIL);

  const phone = footer.locator('a[href="tel:+15852102021"]');
  await expect(phone).toHaveText(PHONE);
  const mail = footer.locator(`a[href="mailto:${EMAIL}"]`);
  await expect(mail).toBeVisible();
  await expect(mail).toHaveClass(/min-w-0/);
  expect(await mail.evaluate((el) => el.querySelector("wbr") !== null)).toBe(true);

  const resources = footer.locator('a[href="/resources"]');
  await expect(resources).toBeVisible();
  await expect(resources).toHaveText("Recommended Resources");
}

const visits = [
  { path: "/", width: 1280, height: 800, title: "signed-out / at desktop 1280x800" },
  { path: "/", width: 390, height: 844, title: "signed-out / at mobile 390x844" },
  { path: "/resources", width: 1280, height: 800, title: "signed-out /resources at desktop 1280x800" },
  { path: "/resources", width: 390, height: 844, title: "signed-out /resources at mobile 390x844" },
];

for (const visit of visits) {
  test(visit.title, async ({ page }) => {
    await page.context().clearCookies();
    await page.setViewportSize({ width: visit.width, height: visit.height });
    await stubNoise(page);
    const response = await page.goto(visit.path, { waitUntil: "domcontentloaded" });
    expect(response).not.toBeNull();
    expect(response!.status()).toBe(200);
    await assertFooterCopy(page);
  });
}

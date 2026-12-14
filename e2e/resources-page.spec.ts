import { test, expect, type Page } from "@playwright/test";
import fs from "fs";
import path from "path";

const COMMISSION = "We may earn a commission at no cost to you.";
const DISCLOSURE =
  "We are Tuttle Twins affiliates. We may earn a commission at no cost to you. It helps support ASA.";

const HREFS = [
  "https://www.tuttletwins.com/collections/books?ref=ASA_cb",
  "https://www.tuttletwins.com/collections/audiobooks?ref=ASA_cb",
  "https://www.tuttletwins.com/pages/academy?ref=ASA_cb",
  "https://www.tuttletwins.com/products/tuttle-twins-giftcard?ref=ASA_cb",
];

async function saveScreenshot(page: Page, filename: string) {
  const shotDir = path.join(process.cwd(), "e2e", "screenshots");
  fs.mkdirSync(shotDir, { recursive: true });
  await page.screenshot({
    path: path.join(shotDir, filename),
    fullPage: true,
  });
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.right > vw + 1 || rect.left < -1) {
        const htmlEl = el as HTMLElement;
        const cls = typeof htmlEl.className === "string" ? htmlEl.className.split(/\s+/)[0] : "";
        offenders.push(
          `${htmlEl.tagName}${cls ? "." + cls : ""} L${Math.round(rect.left)} R${Math.round(rect.right)}`,
        );
        if (offenders.length >= 8) break;
      }
    }
    return {
      vw,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      offenders,
    };
  });

  expect(overflow.scrollWidth, JSON.stringify(overflow)).toBeLessThanOrEqual(overflow.vw + 1);
  expect(overflow.offenders, JSON.stringify(overflow)).toEqual([]);
}

async function assertResourcesPage(page: Page) {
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

  const response = await page.goto("/resources", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(200);

  const h1 = page.getByRole("heading", { level: 1, name: "Recommended Resources" });
  await expect(h1).toBeVisible();
  await expect(page).toHaveTitle(/Recommended Resources/);

  const disclosure = page.getByTestId("resources-disclosure");
  await expect(disclosure).toBeVisible();
  await expect(disclosure).toContainText(DISCLOSURE);

  const links = page.locator('a[href*="?ref=ASA_cb"]');
  await expect(links).toHaveCount(4);

  const disclosureBox = await disclosure.boundingBox();
  const firstLinkBox = await links.first().boundingBox();
  expect(disclosureBox).not.toBeNull();
  expect(firstLinkBox).not.toBeNull();
  expect(disclosureBox!.y + disclosureBox!.height).toBeLessThanOrEqual(firstLinkBox!.y);

  const disclosurePrecedesLink = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="resources-disclosure"]');
    const link = document.querySelector('a[href*="?ref=ASA_cb"]');
    if (!box || !link) return false;
    return (box.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  expect(disclosurePrecedesLink).toBe(true);

  const hrefs = await links.evaluateAll((els) => els.map((el) => el.getAttribute("href")));
  expect(hrefs).toEqual(HREFS);

  for (const link of await links.all()) {
    const rel = (await link.getAttribute("rel")) ?? "";
    expect(rel).toContain("sponsored");
    expect(rel).toContain("noopener");
    expect(await link.getAttribute("target")).toBe("_blank");
    const href = (await link.getAttribute("href")) ?? "";
    expect(href).toContain("?ref=ASA_cb");
  }

  const commissions = page.getByText(COMMISSION, { exact: true });
  expect(await commissions.count()).toBeGreaterThanOrEqual(5);

  const cardCommissions = page.getByTestId("resources-commission");
  await expect(cardCommissions).toHaveCount(4);
  const footerCommission = page.getByTestId("resources-footer-commission");
  await expect(footerCommission).toBeVisible();
  await expect(footerCommission).toHaveText(COMMISSION);

  const linkCount = await links.count();
  for (let i = 0; i < linkCount; i++) {
    const linkBox = await links.nth(i).boundingBox();
    const lineBox = await cardCommissions.nth(i).boundingBox();
    expect(linkBox).not.toBeNull();
    expect(lineBox).not.toBeNull();
    expect(lineBox!.y).toBeGreaterThanOrEqual(linkBox!.y + linkBox!.height - 1);
  }

  const mailto = page.locator('a[href="mailto:contact@americanseekersacademy.com"]');
  await expect(mailto.first()).toBeVisible();
}

test("signed-out /resources at desktop 1280x800", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  try {
    await assertResourcesPage(page);
    const colors = await page.evaluate(() => {
      const rgb = (el: Element, prop: "backgroundColor" | "borderLeftColor") =>
        getComputedStyle(el)[prop];
      const band = document.querySelector('[data-testid="resources-page"] > div');
      const rule = document.querySelector('[data-testid="resources-gold-rule"]');
      const disclosure = document.querySelector('[data-testid="resources-disclosure"]');
      return {
        band: band ? rgb(band, "backgroundColor") : "",
        rule: rule ? rgb(rule, "backgroundColor") : "",
        disclosure: disclosure ? rgb(disclosure, "backgroundColor") : "",
        disclosureBorder: disclosure ? rgb(disclosure, "borderLeftColor") : "",
      };
    });
    expect(colors.band).toBe("rgb(27, 54, 93)");
    expect(colors.rule).toBe("rgb(196, 163, 90)");
    expect(colors.disclosure).toBe("rgb(244, 238, 223)");
    expect(colors.disclosureBorder).toBe("rgb(196, 163, 90)");
    await assertNoHorizontalOverflow(page);
  } finally {
    await saveScreenshot(page, "resources-desktop.png");
  }
});

test("signed-out /resources at mobile 390x844", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  try {
    await assertResourcesPage(page);
    const links = page.locator('a[href*="?ref=ASA_cb"]');
    const linkCount = await links.count();
    for (let i = 0; i < linkCount; i++) {
      const link = links.nth(i);
      const box = await link.boundingBox();
      const parentWidth = await link.evaluate((el) => {
        const parent = el.parentElement;
        if (!parent) return 0;
        const rect = parent.getBoundingClientRect();
        const style = window.getComputedStyle(parent);
        const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        return rect.width - pad;
      });
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(parentWidth - 2);
    }
    await assertNoHorizontalOverflow(page);
  } finally {
    await saveScreenshot(page, "resources-mobile-390.png");
  }
});

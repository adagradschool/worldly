import { expect, test } from "@playwright/test";

async function getMetrics(page, selector) {
  return page.locator(selector).evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {
      left: rect.left,
      right: window.innerWidth - rect.right,
      width: rect.width,
      viewport: window.innerWidth,
    };
  });
}

function expectFullWidth(metrics) {
  expect(metrics.left).toBeLessThanOrEqual(32);
  expect(metrics.right).toBeLessThanOrEqual(32);
  expect(metrics.width / metrics.viewport).toBeGreaterThan(0.95);
}

test.describe("desktop layout width", () => {
  test("signed-out shell fills the desktop viewport", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(".auth-card");

    expectFullWidth(await getMetrics(page, ".auth-card"));
  });

  test("signed-in shell fills the desktop viewport", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Just show me the demo" }).click();
    await page.waitForSelector(".topbar");

    expectFullWidth(await getMetrics(page, ".topbar"));
    expectFullWidth(await getMetrics(page, ".screen"));
  });

  test("history screen uses the full shell width", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Just show me the demo" }).click();
    await page.getByRole("button", { name: "Past", exact: true }).click();
    await page.waitForSelector(".history-list");

    expectFullWidth(await getMetrics(page, ".screen-history"));

    const columns = await page.locator(".history-list").evaluate((node) => {
      return getComputedStyle(node).gridTemplateColumns.split(" ").length;
    });

    expect(columns).toBeGreaterThan(1);
  });
});

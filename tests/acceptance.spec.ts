import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("detects and locates a dependency cycle", async ({ page }) => {
  await page.locator(".dataset-item", { hasText: "库存流水" }).click();
  await expect(page.getByRole("heading", { name: "库存流水" })).toBeVisible();
  await expect(page.locator(".cycle-banner")).toContainText("发现 1 个规则依赖环");
  await expect(page.locator(".cycle-path").first()).toContainText("on_hand");
  await expect(page.locator(".cycle-path").first()).toContainText("reorder_at");

  await page.locator(".diagnostic-item--cycle .diagnostic-refs button").first().click();
  await expect(page.locator(".field-block--open")).toHaveCount(1);
  await expect(page.locator(".rule-focus")).toHaveCount(1);
});

test("reproduces the same fingerprint after save and reload", async ({ page }) => {
  await page.locator(".dataset-item", { hasText: "库存流水" }).click();
  const fingerprint = await page.locator(".fingerprint").innerText();
  await page.locator(".save-button").click();
  await expect(page.locator(".toast")).toContainText("规则已保存");

  await page.reload();
  await expect(page.locator(".fingerprint")).toHaveText(fingerprint);
  await expect(page.locator(".saved-match")).toHaveText("与保存快照一致");
  await expect(page.locator(".cycle-path").first()).toContainText("on_hand");
});

test("remains interactive after the network is disconnected", async ({ page, context }) => {
  const fingerprint = await page.locator(".fingerprint").innerText();
  await context.setOffline(true);
  await expect(page.locator(".network-pill")).toContainText("离线运行");
  await page.locator(".dataset-item", { hasText: "库存流水" }).click();
  await expect(page.locator(".fingerprint")).not.toHaveText(fingerprint);
  await expect(page.locator(".diagnostic-item")).toHaveCount(2);
});

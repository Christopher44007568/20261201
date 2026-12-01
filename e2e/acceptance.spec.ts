import { expect, test } from '@playwright/test';

test.describe('长篇稿件审阅工作区验收', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.document .paragraph', { timeout: 30_000 });
  });

  test('加载 10 万字文档且三类操作混排', async ({ page }) => {
    const titleStats = await page.locator('.topbar .title span').innerText();
    const match = titleStats.match(/([\d,]+)\s*字/);
    expect(match).not.toBeNull();
    const chars = Number((match as RegExpMatchArray)[1].replace(/,/g, ''));
    expect(chars).toBeGreaterThanOrEqual(100_000);

    await expect(page.locator('.stat').filter({ hasText: '编辑' })).toBeVisible();
    await expect(page.locator('.stat').filter({ hasText: '评论' })).toBeVisible();
    await expect(page.locator('.stat').filter({ hasText: '修订建议' })).toBeVisible();

    const queueItems = page.locator('.queue .item');
    await expect.poll(async () => queueItems.count()).toBeGreaterThanOrEqual(50);
  });

  test('虚拟滚动只渲染可见段落并保持滚动可用', async ({ page }) => {
    const rendered = page.locator('.document .paragraph');
    const initialCount = await rendered.count();
    const totalText = await page.locator('.meta').innerText();
    expect(totalText).toContain('共');
    expect(initialCount).toBeLessThan(60);

    const viewport = page.locator('.viewport');
    await viewport.evaluate((element) => {
      element.scrollTop = 40_000;
      element.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(300);
    await expect.poll(async () => rendered.count()).toBeLessThan(60);
    const scrolledMeta = await page.locator('.meta').innerText();
    expect(Number(scrolledMeta.match(/滚动 (\d+)/)?.[1] ?? 0)).toBeGreaterThan(10_000);
  });

  test('连续处理 50 个问题并在刷新后准确恢复', async ({ page }) => {
    await page.getByRole('button', { name: '运行 50 题验收' }).click();

    await expect(page.locator('.result.ok').filter({ hasText: '阶段一' })).toBeVisible({
      timeout: 90_000
    });

    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    await page.waitForSelector('.document .paragraph', { timeout: 30_000 });

    await expect(page.locator('.result.ok').filter({ hasText: '阶段二' })).toBeVisible({
      timeout: 30_000
    });
    const restoredText = await page.locator('.result').filter({ hasText: '阶段二' }).innerText();
    expect(restoredText).toContain('通过');

    const processed = page.locator('.stat.strong');
    await expect(processed).toContainText('已处理 50');
  });

  test('未保存修改在跳转、返回与刷新后保留', async ({ page }) => {
    const firstParagraph = page.locator('.paragraph').first();
    const textarea = firstParagraph.locator('textarea');
    const original = await textarea.inputValue();
    const marker = `【手工未保存 ${Date.now()}】`;
    await textarea.fill(`${original}${marker}`);
    await textarea.dispatchEvent('input');
    await expect(firstParagraph.locator('.dirty')).toContainText('未保存');

    await page.getByRole('button', { name: /下一个问题/ }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /返回原位/ }).click();
    await page.waitForTimeout(200);

    await expect(page.locator('.paragraph').first().locator('.dirty')).toContainText('未保存');
    await expect(page.locator('.paragraph').first().locator('textarea')).toHaveValue(
      new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    );

    await page.reload();
    await page.waitForSelector('.document .paragraph', { timeout: 30_000 });
    await expect(page.locator('.paragraph').first().locator('.dirty')).toContainText('未保存');
    await expect(page.locator('.paragraph').first().locator('textarea')).toHaveValue(
      new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    );
  });

  test('处理计数随标记/采纳准确变化', async ({ page }) => {
    const processedBefore = Number((await page.locator('.stat.strong').innerText()).replace(/\D/g, ''));
    await page.locator('.queue .item .open').first().click();
    await page.getByRole('button', { name: '标记已处理' }).click();
    await expect(page.locator('.stat.strong')).toContainText(`已处理 ${processedBefore + 1}`);

    const suggestion = page.locator('.queue .item').filter({ hasText: '修订建议' }).first();
    await suggestion.locator('.open').click();
    await page.getByRole('button', { name: '采纳建议并处理' }).click();
    await expect(page.locator('.stat.strong')).toContainText(`已处理 ${processedBefore + 2}`);
  });
});

import { expect, test, type Page } from '@playwright/test';

interface UiStats {
  counts: string[];
  fingerprint: string;
  flagged: string;
}

async function stats(page: Page): Promise<UiStats> {
  return {
    counts: await page.locator('.rule-count').allTextContents(),
    fingerprint: (await page.locator('.fingerprint-metric strong').innerText()).trim(),
    flagged: (await page.locator('.metric.accent strong').innerText()).trim(),
  };
}

function expectSameData(actual: UiStats, expected: UiStats): void {
  expect(actual.counts).toEqual(expected.counts);
  expect(actual.fingerprint).toBe(expected.fingerprint);
  expect(actual.flagged).toBe(expected.flagged);
}

test('同时导入 CSV 与校准 JSON，并能精确撤销批量及逐条事务', async ({ page }) => {
  await page.goto('/');
  await page.locator('.import-button').click();
  await page.locator('.import-modal input[type="file"]').nth(0).setInputFiles(
    'public/demo/observations.csv',
  );
  await page.locator('.import-modal input[type="file"]').nth(1).setInputFiles(
    'public/demo/calibration.json',
  );
  await page.getByRole('button', { name: '导入并归并' }).click();
  await expect(page.locator('.import-modal')).toBeHidden();
  await expect(page.locator('.dataset-file > div span')).toContainText('13 归并记录');
  await expect(page.locator('.rule-count')).toHaveText(['4', '7', '4', '5']);
  const initial = await stats(page);

  await page.locator('.rule-card').filter({ hasText: '单位冲突' }).locator('.rule-main').click();
  await expect(page.locator('.result-count')).toContainText('4 / 13 记录');
  await page.locator('.rule-card').filter({ hasText: '单位冲突' }).locator('.rule-batch').click();
  await page.locator('.bulk-modal .button.primary').click();
  await expect(page.locator('.toast-success')).toContainText('批量转换已提交');
  const afterBulk = await stats(page);
  expect(afterBulk.counts[2]).toBe('0');
  expect(afterBulk.fingerprint).not.toBe(initial.fingerprint);

  await page.locator('.top-actions > .icon-button').first().click();
  await expect(page.locator('.toast-success')).toContainText('已撤销');
  expectSameData(await stats(page), initial);

  await page.locator('.history-button').click();
  await page.locator('.history-actions .button').filter({ hasText: '重做' }).click();
  await expect(page.locator('.toast-success')).toContainText('已重做');
  expectSameData(await stats(page), afterBulk);

  await page.locator('.clear-filters').click();
  await expect(page.locator('.result-count')).toContainText('13 / 13 记录');
  await page.locator('tbody tr').first().locator('.row-inspect').click();
  const firstValue = page.locator('.reading-editor').first().locator('.reading-editor-values input').first();
  await firstValue.fill('19.75');
  await page.locator('.checkbox-row input').check();
  await page.locator('.drawer-footer .button.primary').click();
  await expect(page.locator('.toast-success')).toContainText('逐条修复已提交');
  const afterEdit = await stats(page);
  expect(afterEdit.fingerprint).not.toBe(afterBulk.fingerprint);

  await page.locator('.top-actions > .icon-button').first().click();
  await expect(page.locator('.toast-success')).toContainText('已撤销');
  expectSameData(await stats(page), afterBulk);
});

test('200MB 合成数据导入与筛选期间主线程无超过 50ms 的长任务', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/');
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await page.locator('.import-button').click();
  await page.locator('.benchmark-action').click();
  await expect(page.locator('.import-modal')).toBeHidden({ timeout: 240_000 });
  await expect(page.locator('.dataset-file > div span')).toContainText('200.0 MB');

  const recordText = await page.locator('.dataset-file > div span').innerText();
  const recordCount = Number(recordText.match(/([\d,]+) 归并记录/)?.[1].replaceAll(',', ''));
  expect(recordCount).toBeGreaterThan(500_000);
  await expect(page.locator('.long-task-status')).toContainText('主线程长任务 0');

  await page.locator('.rule-card').filter({ hasText: '越界值' }).locator('.rule-main').click();
  await expect(page.locator('.result-count')).not.toContainText(`${recordCount.toLocaleString('zh-CN')} /`);
  await expect(page.locator('.long-task-status')).toContainText('主线程长任务 0');
  const maxLongTask = await page.evaluate(() =>
    Math.max(0, ...performance.getEntriesByType('longtask').map((entry) => entry.duration)),
  );
  expect(maxLongTask).toBeLessThanOrEqual(50);
});

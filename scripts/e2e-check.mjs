// @ts-nocheck
import { chromium } from '@playwright/test';

const baseUrl = process.env.E2E_URL ?? 'http://localhost:4173/';
const failures = [];

function assert(condition, message) {
  if (!condition) {
    failures.push(message);
    console.error(`✗ ${message}`);
  } else {
    console.log(`✓ ${message}`);
  }
}

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error') {
    errors.push(message.text());
  }
});

await page.goto(baseUrl);
await page.waitForSelector('.sheet');
await page.waitForTimeout(200);

const pageProfile = () =>
  page.evaluate(() => ({
    pageCount: document.querySelectorAll('.sheet').length,
    boundaries: [...document.querySelectorAll('.sheet')].map((sheet) => {
      const ids = [...sheet.querySelectorAll('tbody tr')].map((tr) => tr.dataset.rowId);
      return { first: ids[0], last: ids[ids.length - 1], count: ids.length };
    }),
    groupSpread: Object.entries(
      [...document.querySelectorAll('.sheet')].reduce((map, sheet, pageIndex) => {
        for (const tr of sheet.querySelectorAll('tbody tr')) {
          const group = tr.dataset.groupKey;
          if (!map.has(group)) {
            map.set(group, new Set());
          }
          map.get(group).add(pageIndex);
        }
        return map;
      }, new Map()),
    )
      .filter(([, pages]) => pages.size > 1)
      .map(([group]) => group),
    overflowRows: document.querySelectorAll('tr.row-overflow').length,
  }));

const initial = await pageProfile();
assert(initial.pageCount >= 2, `初始数据被拆分为多页（实际 ${initial.pageCount} 页）`);
assert(initial.boundaries.every((item) => item.count > 0), '每页都包含数据行');
assert(initial.groupSpread.length === 0, `同组记录不跨页（跨页分组：${JSON.stringify(initial.groupSpread)}）`);
assert(initial.overflowRows === 0, `默认设置下无超高块（超高行 ${initial.overflowRows}）`);

const setSlider = (testId, value) => page.locator(`input[data-testid="${testId}"]`).fill(String(value));

await setSlider('font-size', 20);
await page.waitForTimeout(300);
const largerFont = await pageProfile();
assert(
  largerFont.pageCount > initial.pageCount,
  `字号增大触发重新分页，页数增加（${initial.pageCount} → ${largerFont.pageCount}）`,
);
assert(largerFont.groupSpread.length === 0, '字号变化后同组记录仍然不跨页');

await setSlider('font-size', 10);
await page.waitForTimeout(300);
const smallerFont = await pageProfile();
assert(
  smallerFont.pageCount < largerFont.pageCount,
  `字号减小触发重新分页，页数减少（${largerFont.pageCount} → ${smallerFont.pageCount}）`,
);

await setSlider('font-size', 13);
await setSlider('margin-top', 40);
await setSlider('margin-bottom', 40);
await page.waitForTimeout(300);
const wideMargin = await pageProfile();
assert(
  JSON.stringify(wideMargin.boundaries) !== JSON.stringify(smallerFont.boundaries) ||
    wideMargin.pageCount !== smallerFont.pageCount,
  `页边距增大触发重新分页（每页行数：${JSON.stringify(wideMargin.boundaries.map((b) => b.count))}）`,
);
assert(wideMargin.groupSpread.length === 0, '页边距变化后同组记录仍然不跨页');

await setSlider('margin-top', 6);
await setSlider('margin-bottom', 6);
await page.waitForTimeout(300);
const narrowMargin = await pageProfile();
assert(
  narrowMargin.pageCount <= wideMargin.pageCount,
  `页边距收窄后页数不增加（${wideMargin.pageCount} → ${narrowMargin.pageCount}）`,
);

const checkboxes = page.locator('.row-select');
const totalRows = await checkboxes.count();
const pinnedTargets = await page.evaluate(() =>
  [...document.querySelectorAll('.sheet')][0]
    ? [...document.querySelectorAll('.sheet')[0].querySelectorAll('tbody tr')]
        .slice(0, 3)
        .map((tr) => tr.dataset.rowId)
    : [],
);
for (const rowId of pinnedTargets) {
  await page.locator(`tr[data-row-id="${rowId}"] .row-select`).check();
}
await page.waitForTimeout(300);

const pinnedRowIds = await page.evaluate(() =>
  [...document.querySelectorAll('tr.row-pinned')].map((tr) => tr.dataset.rowId),
);
assert(
  pinnedRowIds.length === pinnedTargets.length &&
    pinnedTargets.every((id) => pinnedRowIds.includes(id)),
  `勾选的 ${pinnedTargets.length} 行被标记为固定行（实际 ${pinnedRowIds.length} 行）`,
);

const pinnedPages = await page.evaluate(() => {
  const targetSet = new Set([...document.querySelectorAll('tr.row-pinned')].map((tr) => tr.dataset.rowId));
  const pages = new Set();
  document.querySelectorAll('.sheet').forEach((sheet, pageIndex) => {
    for (const tr of sheet.querySelectorAll('tbody tr')) {
      if (targetSet.has(tr.dataset.rowId)) {
        pages.add(pageIndex);
      }
    }
  });
  return [...pages];
});
assert(pinnedPages.length === 1, `固定行全部位于同一页（实际页：${JSON.stringify(pinnedPages)}）`);

const afterPin = await pageProfile();
assert(afterPin.groupSpread.length === 0, '固定行设置后同组记录仍然不跨页');

const manifestText = await page.locator('.manifest-page').first().textContent();
assert(manifestText.includes('第 1 页') && manifestText.includes('行范围'), '分页清单展示页码与行范围');

const csvDownload = page.waitForEvent('download');
await page.getByRole('button', { name: '导出清单 CSV' }).click();
const csv = await csvDownload;
assert((csv.suggestedFilename() ?? '').endsWith('.csv'), '导出 CSV 分页清单（本地下载）');

const jsonDownload = page.waitForEvent('download');
await page.getByRole('button', { name: '导出清单 JSON' }).click();
const json = await jsonDownload;
assert((json.suggestedFilename() ?? '').endsWith('.json'), '导出 JSON 分页清单（本地下载）');

const repeatHeaderCheckbox = page.getByText('每页重复表头').locator('input');
await repeatHeaderCheckbox.uncheck();
await page.waitForTimeout(300);
const headerCount = await page.locator('.sheet thead').count();
const sheetCount = await page.locator('.sheet').count();
assert(headerCount === 0, `关闭重复表头后页面不再渲染表头（${headerCount}/${sheetCount}）`);
await repeatHeaderCheckbox.check();
await page.waitForTimeout(300);
const headerCountAgain = await page.locator('.sheet thead').count();
assert(headerCountAgain === sheetCount, '重新开启后每页恢复表头');

assert(totalRows === 86, `示例数据共 86 行（实际 ${totalRows} 行）`);
assert(errors.length === 0, `运行期无控制台错误（${errors.join(' | ')}）`);

await browser.close();

if (failures.length > 0) {
  console.error(`\n${failures.length} 项验收失败`);
  process.exit(1);
}
console.log('\n全部验收检查通过');

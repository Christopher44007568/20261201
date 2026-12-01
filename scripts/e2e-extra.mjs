// @ts-nocheck
import { chromium } from '@playwright/test';
const failures = [];
const assert = (condition, message) => {
  if (!condition) { failures.push(message); console.error(`✗ ${message}`); }
  else console.log(`✓ ${message}`);
};
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
await page.goto('http://localhost:4791/');
await page.waitForSelector('.sheet');

const csvContent = [
  '分组,订单,客户,备注',
  '甲组,A001,客户甲,短备注',
  '甲组,A002,客户乙,这是一条很长的备注内容，用来验证换行后的行高测量与分页重新计算是否仍然保持同组不跨页的规则。',
  '乙组,B001,客户丙,普通',
  '乙组,B002,客户丁,普通',
  '乙组,B003,客户戊,普通',
].join('\n');
await page.setInputFiles('input[type="file"]', { name: 'custom.csv', mimeType: 'text/csv', buffer: Buffer.from(csvContent, 'utf-8') });
await page.waitForTimeout(300);
const imported = await page.evaluate(() => ({
  rows: document.querySelectorAll('.page-table tbody tr').length,
  headers: [...document.querySelectorAll('.page-table thead th')].map((th) => th.textContent),
  groups: [...new Set([...document.querySelectorAll('tbody tr')].map((tr) => tr.dataset.groupKey))],
}));
assert(imported.rows === 5, `CSV 导入 5 行（实际 ${imported.rows}）`);
assert(imported.headers.includes('订单') && imported.headers.includes('备注'), 'CSV 表头映射为列标题');
assert(imported.groups.includes('甲组') && imported.groups.includes('乙组'), 'CSV 分组列生效');

const afterImport = await page.evaluate(() => {
  const map = new Map();
  document.querySelectorAll('.sheet').forEach((sheet, pageIndex) => {
    for (const tr of sheet.querySelectorAll('tbody tr')) {
      const group = tr.dataset.groupKey;
      if (!map.has(group)) map.set(group, new Set());
      map.get(group).add(pageIndex);
    }
  });
  return [...map.values()].every((set) => set.size === 1);
});
assert(afterImport, '导入数据同样满足同组不跨页');

const printCss = await page.evaluate(() => {
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule.media && rule.media.mediaText.includes('print')) return rule.cssRules.length;
    }
  }
  return 0;
});
assert(printCss > 0, `存在打印媒体样式（${printCss} 条规则）`);

const pageBreak = await page.evaluate(() => {
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule.media && rule.media.mediaText.includes('print')) {
        for (const inner of rule.cssRules) {
          if (inner.selectorText && inner.selectorText.includes('.sheet') && inner.cssText.includes('break')) {
            return true;
          }
        }
      }
    }
  }
  return false;
});
assert(pageBreak, '每个 .sheet 配置 page-break-after 打印分页');

const innerWidth = await page.locator('.sheet > div').first().evaluate((element) => element.offsetWidth);
const a4ShortPx = 210 * (96 / 25.4);
assert(Math.abs(innerWidth - a4ShortPx) < 2, `纸张内部宽度按 A4 纵向渲染（${Math.round(innerWidth)}px）`);

assert(errors.length === 0, `无运行时错误（${errors.join(' | ')}）`);
await browser.close();
if (failures.length) { console.error(`${failures.length} 项失败`); process.exit(1); }
console.log('\n扩展场景全部通过');

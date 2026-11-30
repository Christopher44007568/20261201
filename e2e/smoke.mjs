import { chromium } from '/home/hj/userfeedback2/uid5-0042/node_modules/playwright/index.mjs';

const base = process.env.APP_URL ?? 'http://127.0.0.1:4173';

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

await page.goto(base);
await page.getByRole('button', { name: '载入示例合同' }).click();
const zhPane = page.locator('.pane').first();
const enPane = page.locator('.pane').nth(1);
await expectCount(zhPane.locator('.card'), 8);
await expectCount(enPane.locator('.card'), 8);

const zhCards = zhPane.locator('.card');
const enCards = enPane.locator('.card');
console.log('zh paragraphs:', await zhCards.count());
console.log('en paragraphs:', await enCards.count());
if ((await zhCards.count()) < 7 || (await enCards.count()) < 7) {
  throw new Error('示例合同段落数不符合预期');
}

async function expectCount(locator, expected) {
  for (let i = 0; i < 50; i += 1) {
    if ((await locator.count()) === expected) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`等待 ${expected} 个元素超时，实际 ${await locator.count()}`);
}

// Build two alignments (clause 1 and clause 2).
await zhCards.nth(2).click();
await enCards.nth(2).click();
await page.getByRole('button', { name: '建立对齐' }).click();
await zhCards.nth(3).click();
await enCards.nth(3).click();
await page.getByRole('button', { name: '建立对齐' }).click();

const issueText = await page.locator('.toolbar-stats').innerText();
console.log('stats after linking:', issueText.replace(/\n/g, ' '));
const openCount = Number(/未解决差异 (\d+)/.exec(issueText)?.[1] ?? 0);
if (openCount < 1) {
  throw new Error('应检出示例合同中的金额/日期差异');
}

// Inspect check details and resolve one issue.
await page.getByText('标记已确认').first().click();
const statsAfterResolve = await page.locator('.toolbar-stats').innerText();
console.log('stats after resolve:', statsAfterResolve.replace(/\n/g, ' '));

// Acceptance: deleting one side removes the alignment (no dangling pointer).
const linkedBefore = await page.locator('.tag-aligned').count();
console.log('aligned tags before delete:', linkedBefore);
await zhCards.nth(2).locator('.btn-danger').click();
await page.waitForTimeout(200);
const alignedAfter = await page.locator('.tag-aligned').count();
console.log('aligned tags after delete:', alignedAfter);
if (alignedAfter !== linkedBefore - 2) {
  throw new Error('删除段落后对齐未级联清除');
}

// Reload: localStorage persistence plus dangling alignment sanitization.
await page.reload();
await page.waitForSelector('.card');
const persistAligned = await page.locator('.tag-aligned').count();
console.log('aligned tags after reload:', persistAligned);
if (persistAligned !== 2) {
  throw new Error('刷新后对齐状态未正确持久化');
}

// Export report and verify its required sections.
const reportPromise = page.waitForEvent('download');
await page.getByRole('button', { name: '导出审阅报告' }).click();
const download = await reportPromise;
const report = await download.createReadStream();
const chunks = [];
for await (const chunk of report) chunks.push(chunk);
const text = Buffer.concat(chunks).toString('utf-8');
for (const section of ['未对齐段落', '未解决差异', '全部对齐明细']) {
  if (!text.includes(section)) throw new Error(`报告缺少章节：${section}`);
}
console.log('report bytes:', text.length);

if (errors.length) throw new Error(`页面错误: ${errors.join(' | ')}`);
await browser.close();
console.log('E2E OK');

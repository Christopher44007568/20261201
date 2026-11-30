import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:4174/';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

await page.goto(baseUrl, { waitUntil: 'networkidle' });
await page.locator('.insert-btn.condition').click();
await page.locator('.modal .text-input').fill('高海拔飞行限制');
await page.locator('.modal .text-area').fill(
  '在海拔 3000 米以上区域使用时，请将最大爬升速度降低 20%，并在起飞前完成电机预热。',
);
await page.screenshot({ path: 'artifacts/app-condition-dialog.png', fullPage: true });
await page.locator('.modal-footer .btn.primary').click();
await page.waitForTimeout(250);

const inserted = await page.evaluate(() => ({
  conditionCards: document.querySelectorAll('.condition-card').length,
  previewHasText: document
    .querySelector('.manual-page')
    ?.textContent?.includes('高海拔飞行限制'),
  saved: JSON.parse(localStorage.getItem('branchline-manual-v1') ?? '{}')
    .chapters?.[0]?.blocks?.some(
      (block) => block.title === '高海拔飞行限制',
    ),
}));

await page.reload({ waitUntil: 'networkidle' });
const persisted = await page.evaluate(() => ({
  conditionCards: document.querySelectorAll('.condition-card').length,
  previewHasText: document
    .querySelector('.manual-page')
    ?.textContent?.includes('高海拔飞行限制'),
}));

for (const tab of await page.locator('.model-tab').all()) {
  await tab.click();
  await page.waitForTimeout(80);
  const numbers = await page
    .locator('.preview-chapter-number')
    .allTextContents();
  if (new Set(numbers).size !== numbers.length) {
    errors.push(`重复章节编号: ${numbers.join(',')}`);
  }
}

console.log(JSON.stringify({ inserted, persisted, errors }, null, 2));
await browser.close();

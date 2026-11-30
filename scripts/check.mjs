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
await page.screenshot({ path: 'artifacts/app-default.png', fullPage: true });

const initial = await page.evaluate(() => ({
  chapters: document.querySelectorAll('.outline-row').length,
  models: document.querySelectorAll('.model-row').length,
  previewBlocks: document.querySelectorAll('.preview-block').length,
  numbers: [...document.querySelectorAll('.preview-chapter-number')].map(
    (node) => node.textContent?.trim(),
  ),
  health: document.querySelector('.health-title')?.textContent?.trim(),
}));

await page.locator('.sidebar-heading button[title="管理型号"]').click();
await page.waitForTimeout(250);
await page.screenshot({ path: 'artifacts/app-models.png', fullPage: true });

await page.locator('button[title="移除 AeroSense X1 Pro"]').click();
await page.waitForTimeout(250);
const removal = await page.evaluate(() => ({
  banner: document.querySelector('.unreachable-banner')?.textContent?.trim(),
  unreachableBlocks: document.querySelectorAll('.condition-unreachable').length,
  health: document.querySelector('.health-card.warning .health-title')?.textContent?.trim(),
  models: document.querySelectorAll('.manager-model').length,
}));
await page.locator('.modal-close').click();
await page.waitForTimeout(200);
await page.screenshot({ path: 'artifacts/app-unreachable.png', fullPage: true });

await page.locator('.view-switch button').nth(1).click();
await page.waitForTimeout(250);
const compare = await page.evaluate(() => ({
  columns: document.querySelectorAll('.compare-column').length,
  highlighted: document.querySelectorAll('.compare-block.is-different').length,
  summary: document.querySelector('.diff-summary')?.textContent?.replace(/\s+/g, ' ').trim(),
}));
await page.screenshot({ path: 'artifacts/app-compare.png', fullPage: true });

console.log(JSON.stringify({ initial, removal, compare, errors }, null, 2));
await browser.close();

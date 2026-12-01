import { chromium } from 'playwright';
 
// 前置：先运行 `npm run build`，再运行 `npx vite preview --port 4173`
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173/';
const failures = [];
const externalRequests = [];
 
const browser = await chromium.launch({ headless: true, args: ['--no-proxy-server'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(`console: ${m.text()}`);
});
page.on('request', (req) => {
  const host = new URL(req.url()).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host)) externalRequests.push(req.url());
});
 
await page.goto(base, { waitUntil: 'networkidle' });
await page.locator('contract-checker-app').waitFor();
 
// 1) 示例合同自洽：无“差异”错误，依赖校验通过
await page.getByText('差异 0').waitFor({ timeout: 5000 });
const okCount = await page.getByText('与主金额、税率推算结果').count();
if (okCount < 2) failures.push(`expected >=2 DEPENDENCY_OK, got ${okCount}`);
 
// 2) 抽取明细覆盖三个区域（Lit 使用 shadow DOM，需读 shadowRoot）
const appText = () =>
  page.evaluate(() => document.querySelector('contract-checker-app').shadowRoot.textContent);
const tableText = await appText();
for (const label of ['正文', '表格', '附件', '中文大写', '阿拉伯数字', '13.00%']) {
  if (!tableText.includes(label)) failures.push(`missing label: ${label}`);
}
 
// 3) 修改主金额 → 依赖项重新校验并报差异
const principalInput = page.locator('contract-checker-app input');
await principalInput.fill('2000000');
await page.getByText('已修改，依赖项（税额 / 价税合计）已重新校验').waitFor();
const stale = await page.getByText('依赖项重新校验：').count();
if (stale < 2) failures.push(`expected >=2 DEPENDENCY_STALE after edit, got ${stale}`);
const body = await appText();
if (!body.includes('2260000.00')) failures.push('expected recomputed gross 2260000.00');
await page.getByText('恢复识别值').click();
await page.getByText('差异 0').waitFor();
 
// 4) 同币种小数格式差异不算金额变化
const bodyArea = page.locator('contract-checker-app textarea').first();
const original = await bodyArea.inputValue();
await bodyArea.fill('合同金额为人民币1,000,000.00元，合同金额1000000元，合同金额￥1000000.0元。');
await page.getByText('差异 0').waitFor();
const fmt = await page.getByText('小数格式/大小写差异不计为金额变化').count();
if (fmt < 1) failures.push('expected FORMAT_ONLY_DIFF info');
 
// 5) 大写与小写不一致 → 报差异
await bodyArea.fill('合同金额为人民币1,000,000.00元（大写：壹佰零壹万元整）。');
await page.getByText(/存在 2 种不同数值/).waitFor();
 
await bodyArea.fill(original);
 
if (externalRequests.length) failures.push(`external requests: ${externalRequests.join(', ')}`);
await page.screenshot({ path: '/tmp/checker-ui.png', fullPage: true });
await browser.close();
 
if (failures.length) {
  console.error('FAILURES:\n' + failures.join('\n'));
  process.exit(1);
}
console.log('browser-check: all assertions passed');

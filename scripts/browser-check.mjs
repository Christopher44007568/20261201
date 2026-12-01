import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const fixture = process.argv[2];
if (!fixture) throw new Error('Usage: node scripts/browser-check.mjs <fixture-directory>');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
const failures = [];
const externalRequests = [];
page.on('console', (message) => {
  if (message.type() === 'error') failures.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`));
page.on('request', (request) => {
  const url = new URL(request.url());
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) externalRequests.push(request.url());
});

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.screenshot({ path: '/tmp/archive-initial.png', fullPage: true });
await page.locator('#directory-input').setInputFiles(fixture);
await page.getByText(/编目完成：/).waitFor({ timeout: 120_000 });
await page.screenshot({ path: '/tmp/archive-results.png', fullPage: true });
await page.getByRole('tab', { name: /文件清单/ }).click();
await page.locator('.table-summary').waitFor();
await page.screenshot({ path: '/tmp/archive-files.png', fullPage: true });

const stats = await page.locator('.stats').innerText();
const tableSummary = await page.locator('.table-summary').innerText();
console.log('STATS\n' + stats);
console.log('TABLE\n' + tableSummary);

await page.getByPlaceholder('筛选路径、扩展名或 SHA-256').fill('record-0700.csv');
await page.waitForTimeout(150);
const filteredRows = await page.locator('.file-table tbody tr').count();
if (filteredRows !== 1) failures.push(`Expected 1 filtered row, received ${filteredRows}`);
await page.getByPlaceholder('筛选路径、扩展名或 SHA-256').fill('');
await page.waitForTimeout(100);

await page.locator('.tree-label', { hasText: '批量语料' }).first().click();
await page.waitForTimeout(100);
const scoped = await page.locator('.table-summary').innerText();
if (!scoped.includes('批量语料')) failures.push(`Tree scope not applied: ${scoped}`);
await page.locator('.scope-chip button').click();

await page.getByRole('tab', { name: /校验报告/ }).click();
await page.waitForTimeout(100);
const issues = await page.locator('.issue-list').innerText();
if (!issues.includes('缺页')) failures.push('Missing-page issue was not rendered');
await page.screenshot({ path: '/tmp/archive-issues.png', fullPage: true });

const ruleInput = page.locator('input[accept*="json"]');
await ruleInput.setInputFiles({
  name: 'broken.json',
  mimeType: 'application/json',
  buffer: Buffer.from('{'),
});
await page.getByText('规则文件无效，当前规则保持不变。').waitFor();
if (!await page.locator('.results-heading').isVisible()) failures.push('Broken rule aborted the current report');
await ruleInput.setInputFiles('public/sample-rules.json');
await page.getByText('本地规则已加载并重新校验。').waitFor();

const jsonDownload = page.waitForEvent('download');
await page.getByRole('button', { name: /导出 JSON/ }).click();
const jsonPath = '/tmp/archive-report.json';
await (await jsonDownload).saveAs(jsonPath);
const report = JSON.parse(await readFile(jsonPath, 'utf8'));
if (report.schema !== 'archive-catalog-report/v1') failures.push('JSON report schema is invalid');
if (report.summary.fileCount !== 1406) failures.push(`JSON file count is ${report.summary.fileCount}`);
if (!report.findings.some((finding) => finding.check === 'missing-pages')) {
  failures.push('JSON report has no missing-page finding');
}

const htmlDownload = page.waitForEvent('download');
await page.getByRole('button', { name: /导出可读报告/ }).click();
const htmlPath = '/tmp/archive-report.html';
await (await htmlDownload).saveAs(htmlPath);
const html = await readFile(htmlPath, 'utf8');
if (!html.includes('archive-catalog-report/v1')) failures.push('HTML report is missing schema metadata');

const fallbackSummary = await page.evaluate(() => ({
  fileRows: document.querySelectorAll('.file-table tbody tr').length,
  treeNodes: document.querySelectorAll('.tree-row').length,
  issues: document.querySelectorAll('.finding').length,
}));
console.log('DOM\n' + JSON.stringify(fallbackSummary, null, 2));
console.log('JSON\n' + JSON.stringify(report.summary, null, 2));
console.log('EXTERNAL_REQUESTS\n' + JSON.stringify(externalRequests, null, 2));

await page.addInitScript(() => {
  const fileHandle = (name, content) => ({
    kind: 'file',
    name,
    getFile: async () => new File([content], name, { type: 'text/plain', lastModified: 0 }),
  });
  const emptyDirectory = {
    kind: 'directory',
    name: '空目录',
    async *values() {},
  };
  const pagesDirectory = {
    kind: 'directory',
    name: '卷宗-001',
    async *values() {
      yield fileHandle('页-001.jpg', 'page one');
      yield fileHandle('页-002.jpg', 'page two');
    },
  };
  const root = {
    kind: 'directory',
    name: '目录句柄样本',
    async *values() {
      yield pagesDirectory;
      yield fileHandle('a.txt', 'duplicate');
      yield fileHandle('b.txt', 'duplicate');
      yield emptyDirectory;
    },
  };
  Object.defineProperty(window, 'showDirectoryPicker', {
    configurable: true,
    value: async () => root,
  });
});
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '选择本地目录' }).click();
await page.getByText(/编目完成：/).waitFor({ timeout: 30_000 });
const handleChecks = await page.locator('.check-card').allInnerTexts();
if (!handleChecks.some((text) => text.includes('空目录') && text.includes('1 项问题'))) {
  failures.push('Directory-handle scan did not detect the empty directory');
}
const handleSummary = await page.locator('.stats').innerText();
if (!handleSummary.includes('4')) failures.push(`Directory-handle scan file count is wrong:\n${handleSummary}`);
console.log('DIRECTORY_HANDLE\n' + handleChecks.join(' | '));

console.log('FAILURES\n' + JSON.stringify(failures, null, 2));

await browser.close();
if (failures.length || externalRequests.length) process.exitCode = 1;

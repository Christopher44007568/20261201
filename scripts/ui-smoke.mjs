import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const server = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    '--host',
    '127.0.0.1',
    '--port',
    '4173',
    '--strictPort',
  ],
  { stdio: 'ignore' },
);
process.on('exit', () => server.kill());
for (let attempt = 0; attempt < 50; attempt += 1) {
  try {
    const response = await fetch('http://127.0.0.1:4173/');
    if (response.ok) break;
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1580, height: 980 } });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.locator('.group-card').first().waitFor();

const initialGroups = await page.locator('.group-card').count();
if (initialGroups !== 10) throw new Error(`Expected 10 groups, got ${initialGroups}`);

await page.locator('.field-row[data-field-id="industry"]').click();
await page.locator('.option-card:not([disabled])').first().click();
await page.locator('.field-row[data-field-id="contactName"]').click();
await page.locator('.option-card:not([disabled])').first().click();

const industryBefore = await page
  .locator('.field-row[data-field-id="industry"] .field-value')
  .innerText();
await page.locator('[data-action="field-clear"]').click();
const industryAfter = await page
  .locator('.field-row[data-field-id="industry"] .field-value')
  .innerText();
if (!industryAfter.includes(industryBefore.trim())) {
  throw new Error('Clearing contactName changed another confirmed field');
}

await page.locator('.field-row[data-field-id="billingAddress"]').click();
await page.locator('.option-card:not([disabled])').first().click();

await page.screenshot({
  path: 'artifacts/merge-desk.png',
  fullPage: true,
});

await page.locator('[data-action="preset-portal"]').click();
await page.locator('[data-action="apply-mapping"]').click();
await page.waitForFunction(
  () => document.querySelectorAll('.group-card').length === 4,
);
const mappedGroups = await page.locator('.group-card').count();
if (mappedGroups !== 4) throw new Error(`Expected 4 portal groups, got ${mappedGroups}`);
const mappingNotice = await page.locator('.mapping-notice').innerText();
if (!mappingNotice.includes('失效 1')) {
  throw new Error(`Expected one key-dependent invalidation: ${mappingNotice}`);
}

await page.locator('[data-action="export"]').first().click();
await page.locator('[data-export-dialog]').waitFor();
const exportText = await page.locator('[data-export-dialog]').innerText();
for (const required of ['未解决冲突', '失效决定审计', '来源位置', '下载 JSON']) {
  if (!exportText.includes(required)) {
    throw new Error(`Export dialog missing: ${required}`);
  }
}
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-action="download-export"]').click(),
]);
const exported = JSON.parse(
  await readFile(await download.path(), 'utf8'),
);
if (exported.summary.invalidatedDecisions !== 1) {
  throw new Error('Export did not retain the invalidated decision audit');
}
if (
  !exported.groups.every((group) =>
    group.fields.every((field) => field.sourceLocations.length > 0),
  )
) {
  throw new Error('Export is missing candidate source locations');
}
if (exported.summary.unresolvedConflictCount < 1) {
  throw new Error('Export is missing unresolved conflicts');
}
await page.screenshot({
  path: 'artifacts/merge-desk-export.png',
  fullPage: true,
});

if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`);
console.log(
  JSON.stringify({ initialGroups, mappedGroups, undismissedErrors: errors.length }),
);
await browser.close();
server.kill();

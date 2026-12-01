// @ts-nocheck
import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('http://localhost:4791/');
await page.waitForSelector('.sheet');
await page.waitForTimeout(400);
const sheetCount = await page.locator('.sheet').count();
await page.pdf({
  path: 'artifacts/print-output.pdf',
  width: '210mm',
  height: '297mm',
  printBackground: true,
  margin: { top: '0', right: '0', bottom: '0', left: '0' },
});
console.log('app pages:', sheetCount);
await browser.close();

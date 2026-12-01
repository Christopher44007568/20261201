// @ts-nocheck
import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
await page.goto('http://localhost:4791/');
await page.waitForSelector('.sheet');
await page.waitForTimeout(400);
await page.screenshot({ path: 'artifacts/screen-preview.png', fullPage: false });
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(200);
await page.screenshot({ path: 'artifacts/screen-print.png', fullPage: true });
await browser.close();
console.log('screenshots saved');

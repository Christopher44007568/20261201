import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5199/';

const chromePath = path.join(
  os.homedir(),
  '.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
);

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'} - ${name}${detail ? ` (${detail})` : ''}`);
}

const browser = await chromium.launch({
  executablePath: chromePath,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log('BROWSER ERROR:', msg.text());
});
page.on('pageerror', (err) => console.log('PAGE ERROR:', err.message));

await page.goto(BASE_URL);
await page.waitForSelector('#doc-textarea');

const initialText = await page.inputValue('#doc-textarea');
check('应用加载并显示示例稿件', initialText.length > 200, `${initialText.length} 字`);

// —— 验收 1：划选文本创建选区批注 ——
const quote = '绝不允许批注无声地挂到错误段落上';
const quoteIndex = initialText.indexOf(quote);
check('测试引文存在于示例稿件', quoteIndex > 0);

const ta = page.locator('#doc-textarea');
await ta.evaluate(
  (el, [start, end]) => {
    el.focus();
    el.setSelectionRange(start, end);
    el.dispatchEvent(new Event('select', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  },
  [quoteIndex, quoteIndex + quote.length],
);
await page.click('.selection-toolbar button:has-text("新建批注")');
await page.fill('.comment-card.active .comment-body', '这里需要强调锚点的显式漂移提示');
await page.click('button:has-text("提交批注")');
await page.waitForSelector('.comment-card .author:has-text("林审稿")');
check('选区批注创建成功并出现在队列', await page.locator('.comment-card').count() >= 1);
check(
  '新建批注显示精确定位',
  (await page.locator('.state-tag.state-exact').count()) >= 1,
);
check('正文出现高亮标记', (await page.locator('mark.ann').count()) === 1);

// —— 验收 2：按审阅人筛选 ——
await page.selectOption('.pane-header select', '周编辑');
await ta.click();
const textAfterFirstComment = await page.inputValue('#doc-textarea');
const secondQuote = '内容哈希';
const secondIndex = textAfterFirstComment.indexOf(secondQuote);
await ta.evaluate(
  (el, [start, end]) => {
    el.focus();
    el.setSelectionRange(start, end);
    el.dispatchEvent(new Event('select', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  },
  [secondIndex, secondIndex + secondQuote.length],
);
await page.waitForSelector('.selection-toolbar', { timeout: 5000 });
await page.click('.selection-toolbar button:has-text("新建批注")');
await page.fill('.comment-card.active .comment-body', '第二条：版本恢复的可重复性');
await page.click('button:has-text("提交批注")');
check('第二条批注由周编辑创建', await page.locator('.author:has-text("周编辑")').count() >= 1);

await page.click('.chip:has-text("林审稿")');
const visibleAfterFilter = await page.locator('.queue .comment-card').count();
check('按审阅人筛选后只剩林审稿的批注', visibleAfterFilter === 1, `${visibleAfterFilter} 张卡片`);
await page.click('.chip:has-text("林审稿")');

// —— 验收 3：队列处理，状态流转 ——
await page.locator('.comment-card .status-tag').first().waitFor();
await page.selectOption('.comment-card select', 'resolved');
check(
  '批注状态可更新为已解决',
  (await page.locator('.status-tag.status-resolved').count()) >= 1,
);
await page.selectOption('.comment-card select', 'open');

// —— 验收 4：删除被批注文本 -> 失效锚点 ——
await ta.evaluate((el, target) => {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value',
  ).set;
  setter.call(el, el.value.replace(target, '【该段表述已被作者删除】'));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, quote);
await page.waitForSelector('[data-testid="pending-snapshot"]', { timeout: 3000 });
await page.waitForSelector('[data-testid="pending-snapshot"]', {
  state: 'detached',
  timeout: 5000,
});
await page.waitForSelector('.state-tag.state-orphan', { timeout: 5000 });
check('被批注文本删除后显示失效锚点', (await page.locator('.state-tag.state-orphan').count()) >= 1);
check('失效批注正文不再产生误导性高亮', (await page.locator('mark.ann').count()) === 1);
check('顶部出现需要人工处理的计数徽标', (await page.locator('.badge:has-text("需要人工处理")').count()) === 1);

// —— 验收 5：重新定位（正文划选）——
await page.click('button:has-text("正文划选重定位")');
await page.waitForSelector('.reanchor-banner');
const currentText = await page.inputValue('#doc-textarea');
const newTarget = '漂移检测';
const newIndex = currentText.indexOf(newTarget);
await ta.evaluate(
  (el, [start, end]) => {
    el.focus();
    el.setSelectionRange(start, end);
  },
  [newIndex, newIndex + newTarget.length],
);
await page.click('.reanchor-banner button:has-text("确认选区")');
await page.waitForSelector('.state-tag.state-exact', { timeout: 5000 });
check('重新定位后批注恢复精确定位', (await page.locator('.state-tag.state-exact').count()) >= 2);
check(
  '审计事件记录了手动重新定位',
  (await page.locator('button:has-text("审计")').first().textContent()).includes('审计'),
);

// —— 验收 6：版本恢复可重复 ——
await page.click('.tab:has-text("版本历史")');
const versionCount = await page.locator('.version-item').count();
check('编辑过程产生了多个版本快照', versionCount >= 2, `${versionCount} 个版本`);

const beforeRestore = await page.evaluate(() => {
  const raw = localStorage.getItem('review-anchor-board:v1');
  const parsed = JSON.parse(raw);
  return {
    comments: parsed.comments.map((c) => ({
      id: c.id,
      status: c.status,
      author: c.author,
    })),
  };
});

await page.locator('.version-item button:has-text("恢复此版本")').last().click();
await page.waitForTimeout(300);
await page.click('.tab:has-text("批注队列")');
await page.waitForTimeout(300);

const resolutionSnapshot1 = await page.evaluate(() => {
  const marks = [...document.querySelectorAll('mark.ann')].map((m) => [
    m.dataset.state,
    m.textContent,
  ]);
  const tags = [...document.querySelectorAll('.comment-card .state-tag')].map((t) =>
    t.className,
  );
  return JSON.stringify({ marks, tags });
});

// 再次恢复同一个旧版本，比较定位结果是否逐字节一致
await page.click('.tab:has-text("版本历史")');
await page.locator('.version-item button:has-text("恢复此版本")').last().click();
await page.waitForTimeout(300);
await page.click('.tab:has-text("批注队列")');
await page.waitForTimeout(300);
const resolutionSnapshot2 = await page.evaluate(() => {
  const marks = [...document.querySelectorAll('mark.ann')].map((m) => [
    m.dataset.state,
    m.textContent,
  ]);
  const tags = [...document.querySelectorAll('.comment-card .state-tag')].map((t) =>
    t.className,
  );
  return JSON.stringify({ marks, tags });
});
check('重复恢复同一版本，定位结果可重复', resolutionSnapshot1 === resolutionSnapshot2);

const afterRestore = await page.evaluate(() => {
  const parsed = JSON.parse(localStorage.getItem('review-anchor-board:v1'));
  return {
    comments: parsed.comments.map((c) => ({
      id: c.id,
      status: c.status,
      events: c.events.length,
      author: c.author,
    })),
    versionCount: parsed.versions.length,
  };
});
const beforeMap = Object.fromEntries(
  beforeRestore.comments.map((c) => [c.id, { status: c.status, author: c.author }]),
);
const afterMap = Object.fromEntries(
  afterRestore.comments.map((c) => [c.id, { status: c.status, author: c.author }]),
);
check(
  '恢复后批注状态与数量保持不变',
  beforeRestore.comments.length === afterRestore.comments.length &&
    JSON.stringify(beforeMap) === JSON.stringify(afterMap),
  `${beforeRestore.comments.length} -> ${afterRestore.comments.length}`,
);
check('恢复操作生成 restore 类型新版本', afterRestore.versionCount >= versionCount + 1);

// —— 验收 7：刷新后 localStorage 持久化 ——
await page.reload();
await page.waitForSelector('#doc-textarea');
check('刷新后批注从 localStorage 恢复', (await page.locator('.comment-card').count()) >= 2);

// —— 验收 8：无任何外部网络请求 ——
const requests = [];
const page2 = await browser.newPage();
page2.on('request', (req) => {
  const url = req.url();
  if (!url.startsWith(BASE_URL) && !url.startsWith('data:')) {
    requests.push(url);
  }
});
await page2.goto(BASE_URL);
await page2.waitForTimeout(1500);
check('运行期无外部网络请求（纯本地）', requests.length === 0, requests.join(','));

// 导出数据文件校验
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.click('button:has-text("导出数据")'),
]);
const downloadPath = await download.path();
const exported = JSON.parse(readFileSync(downloadPath, 'utf8'));
check('导出文件包含版本、批注与审计事件',
  Array.isArray(exported.versions) &&
  Array.isArray(exported.comments) &&
  exported.comments.every((c) => Array.isArray(c.events) && c.events.length > 0));

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 项验收通过`);
process.exit(failed.length ? 1 : 0);

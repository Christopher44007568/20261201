/* UI 冒烟测试：渲染、删除阻止对话框、发布流程 */
const assert = require('node:assert');
const { chromium } = require('playwright-core');

const EXE =
  '/home/hj/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell';

(async () => {
  const browser = await chromium.launch({
    executablePath: EXE,
    args: ['--no-proxy-server'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:4519/', { waitUntil: 'networkidle' });

  // 渲染出种子步骤
  await page.waitForSelector('sop-step-node');
  const count = await page.locator('sop-step-node').count();
  assert.ok(count >= 5, `应渲染至少 5 个步骤节点，实际 ${count}`);
  console.log('✓ 步骤节点渲染数量:', count);

  // 删除被引用步骤 → 出现阻止对话框
  const first = page.locator('sop-step-node').first();
  await first.locator('button.danger').first().click();
  await page.waitForSelector('text=无法删除该步骤');
  const reasonText = await page.locator('.reason').first().innerText();
  assert.match(reasonText, /加热反应/);
  assert.match(reasonText, /样品准备/);
  console.log('✓ 删除阻止对话框:', reasonText.trim());
  await page.locator('button:has-text("知道了")').click();

  // 打开发布预览 → 首次发布全部为新增
  await page.locator('button:has-text("查看结构变化并发布")').click();
  await page.waitForSelector('sop-diff-dialog .box');
  const added = await page.locator('sop-diff-dialog .tag:has-text("新增")').count();
  assert.ok(added >= 5, '首次发布应全部标记为新增');
  console.log('✓ 首次发布预览，新增条目:', added);
  await page.locator('sop-diff-dialog button:has-text("确认发布")').click();
  await page.waitForSelector('text=当前版本 v1');
  console.log('✓ 发布成功，版本徽章更新为 v1');

  // 发布后无变化 → 确认发布按钮禁用
  await page.locator('button:has-text("查看结构变化并发布")').click();
  await page.waitForSelector('sop-diff-dialog .box');
  const disabled = await page
    .locator('sop-diff-dialog button:has-text("确认发布")')
    .isDisabled();
  assert.ok(disabled, '无变化时确认发布应禁用');
  console.log('✓ 无变化时发布按钮禁用');
  await page.locator('sop-diff-dialog button:has-text("返回编辑")').click();

  // 编辑标题产生变化 → 再次预览出现「修改」
  const titleInput = page
    .locator('sop-step-node')
    .first()
    .locator('.card > .head > input.title')
    .first();
  await titleInput.fill('样品准备（修订）');
  await page.locator('button:has-text("查看结构变化并发布")').click();
  await page.waitForSelector('sop-diff-dialog .tag:has-text("修改")');
  console.log('✓ 修改标题后差异预览出现「修改」条目');

  assert.deepStrictEqual(errors, [], '页面不应有 JS 错误');
  console.log('✓ 无页面 JS 错误');

  // 拖拽跨层移动：把「加热反应」拖入「样品准备」作为子步骤
  const dnd = await page.evaluate(() => {
    const root = document.querySelector('sop-editor').shadowRoot;
    const nodes = [...root.querySelectorAll('sop-step-node')];
    const top = nodes.filter(
      (n) => !n.parentElement.closest('sop-step-node'),
    );
    const byTitle = (list, t) =>
      list.find(
        (n) => n.shadowRoot.querySelector('.card > .head > input.title').value.includes(t),
      );
    const src = byTitle(top, '加热反应');
    const dst = byTitle(top, '样品准备');
    const dt = new DataTransfer();
    const handle = src.shadowRoot.querySelector('.handle');
    handle.dispatchEvent(new DragEvent('dragstart', { bubbles: true, composed: true, dataTransfer: dt }));
    const head = dst.shadowRoot.querySelector('.card > .head');
    const r = head.getBoundingClientRect();
    const opts = {
      bubbles: true, composed: true, dataTransfer: dt,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
    };
    head.parentElement.dispatchEvent(new DragEvent('dragover', opts));
    head.parentElement.dispatchEvent(new DragEvent('drop', opts));
    handle.dispatchEvent(new DragEvent('dragend', { bubbles: true, composed: true }));
    return new Promise((resolve) =>
      setTimeout(() => {
        const draft = JSON.parse(localStorage.getItem('sop-editor:draft'));
        const read = (list, d) =>
          list.flatMap((s) => [
            `${'  '.repeat(d)}${s.title}`,
            ...read(s.children, d + 1),
          ]);
        resolve(read(draft.steps, 0));
      }, 100),
    );
  });
  console.log('拖拽后结构:', JSON.stringify(dnd));
  assert.ok(
    dnd.some((t) => t.startsWith('  ') && t.includes('加热反应')),
    '加热反应应成为子步骤',
  );
  console.log('✓ 拖拽跨层移动成功，子步骤与引用保持合法');

  // 引用完整性：移动后所有跳转条件的目标步骤必须仍然存在
  const refsOk = await page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem('sop-editor:draft'));
    const ids = new Set();
    const conds = [];
    const walk = (list) =>
      list.forEach((s) => {
        ids.add(s.id);
        s.conditions.forEach((c) => conds.push(c));
        walk(s.children);
      });
    walk(draft.steps);
    return conds.every((c) => !c.targetStepId || ids.has(c.targetStepId));
  });
  assert.ok(refsOk, '移动后不应存在悬空引用');
  console.log('✓ 移动后所有条件引用均有效');

  await browser.close();
  console.log('\n全部 UI 冒烟测试通过');
})().catch((e) => {
  console.error('UI 冒烟测试失败:', e);
  process.exit(1);
});

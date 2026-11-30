import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});

before(async () => {
  for (const key of [
    'window', 'document', 'customElements', 'HTMLElement', 'Node',
    'localStorage', 'CustomEvent', 'Event',
  ]) {
    globalThis[key] = dom.window[key];
  }
  globalThis.confirm = () => true;
  await import('../dist/main.js');
});

test('UI：应用挂载并渲染全部对齐行', () => {
  const app = document.querySelector('tm-app');
  assert.ok(app, 'tm-app 已挂载');
  const rows = document.querySelectorAll('.row');
  assert.equal(rows.length, 13); // 10 匹配 + 1 删 + 1 增 + 1 移动
  assert.ok(document.querySelector('.row-move'), '移动行已渲染');
});

test('UI：统计面板分开显示格式与内容差异', () => {
  const cards = [...document.querySelectorAll('.stat-card')];
  const byLabel = Object.fromEntries(
    cards.map((c) => [
      c.querySelector('.stat-label').textContent,
      c.querySelector('.stat-value').textContent,
    ]),
  );
  assert.equal(byLabel['纯格式差异'], '1');
  assert.equal(byLabel['内容差异'], '2');
  assert.equal(byLabel['移动段'], '1');
});

test('UI：点击选择后合并预览与页码影响联动更新', () => {
  const moveRow = document.querySelector('.row-move');
  const btn = [...moveRow.querySelectorAll('.choice-btn')]
    .find((b) => b.textContent.includes('放回原位'));
  btn.click();
  // 合并预览中“公路”句应回到“同行提问”之前
  const text = document.querySelector('tm-merged').textContent;
  assert.ok(
    text.indexOf('那段路现在修成公路了。') < text.indexOf('您还记得同行的都有谁吗？'),
  );
  // 页码影响表仍只触及 2、3 页
  const cells = [...document.querySelectorAll('.impact-table td')]
    .map((td) => td.textContent);
  assert.ok(!cells.includes('第 1 页'));
});

test('UI：保存后取消合并恢复选择状态', () => {
  const [saveBtn, cancelBtn] = [...document.querySelectorAll('.actions .btn')]
    .filter((b) => ['保存合并', '取消合并'].includes(b.textContent));
  const findBtn = (label) =>
    [...document.querySelector('.row-move').querySelectorAll('.choice-btn')]
      .find((b) => b.textContent.includes(label));
  // 上一用例已选择“放回原位”，先保存，再改选，再取消
  saveBtn.click();
  findBtn('采用新位置').click();
  assert.ok(findBtn('采用新位置').classList.contains('active'));
  cancelBtn.click();
  assert.ok(findBtn('放回原位').classList.contains('active'), '取消后恢复已保存的选择');
  // 清理持久化，避免影响其它用例
  localStorage.clear();
});

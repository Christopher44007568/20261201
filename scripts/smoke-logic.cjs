/* 核心逻辑冒烟测试：跨层移动、删除阻止、发布差异 */
const assert = require('node:assert');

// store 依赖 localStorage，Node 环境下打桩
const mem = new Map();
global.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { SopStore } = require('/tmp/soptest/store.js');
const { diffDocuments } = require('/tmp/soptest/diff.js');
const { flattenSteps, findStep } = require('/tmp/soptest/model.js');

const store = new SopStore();
const ids = () => flattenSteps(store.draft.steps).map((f) => [f.ordinal, f.step.title]);

// 种子数据：1 样品准备(1.1 称量样品, 1.2 记录编号) 2 加热反应(条件→1) 3 结果判定
const [s1, s2, s3] = store.draft.steps;

// 1) 删除被条件引用的步骤必须被阻止并给出原因
let res = store.deleteStep(s1.id);
assert.strictEqual(res.ok, false, '删除被引用步骤应被阻止');
assert.strictEqual(res.reasons.length, 1);
assert.match(res.reasons[0].ownerStepTitle, /加热反应/);
assert.match(res.reasons[0].targetStepTitle, /样品准备/);
console.log('✓ 删除被引用步骤被阻止，原因:', res.reasons[0]);

// 2) 删除未被引用的步骤可以成功
res = store.deleteStep(s3.id);
assert.strictEqual(res.ok, true, '删除未引用步骤应成功');
console.log('✓ 删除未引用步骤成功');

// 3) 跨层移动：把「加热反应」移入「样品准备」作为子步骤
res = store.moveStep(s2.id, s1.id, 'into');
assert.strictEqual(res.ok, true, '跨层移动应成功');
assert.strictEqual(findStep(store.draft.steps, s2.id).parent.id, s1.id);
// 引用保持合法：s2 的条件仍指向 s1
assert.strictEqual(s2.conditions[0].targetStepId, s1.id);
assert.ok(findStep(store.draft.steps, s2.conditions[0].targetStepId), '引用目标仍存在');
console.log('✓ 跨层移动成功，结构:', JSON.stringify(ids()));

// 4) 不能移动到自身子树内
res = store.moveStep(s1.id, s1.children[0].id, 'into');
assert.strictEqual(res.ok, false, '移动到自身子步骤内应被阻止');
console.log('✓ 移动到自身子树被阻止:', res.reason);

// 5) 子步骤跨层提升到顶层
const s11 = s1.children.find((c) => c.title === '称量样品');
const s12 = s1.children.find((c) => c.title === '记录编号');
res = store.moveStep(s11.id, s12.id, 'after');
assert.strictEqual(res.ok, true);
assert.strictEqual(findStep(store.draft.steps, s11.id).parent.id, s1.id, '同级重排');
console.log('✓ 同级重排成功，结构:', JSON.stringify(ids()));

// 6) 发布 + 差异
const snap1 = store.publish();
assert.strictEqual(snap1.version, 1);
store.update((d) => {
  d.steps.push({ ...JSON.parse(JSON.stringify(s3)), id: 'step-new-1', title: '清洗器具', children: [] });
});
store.moveStep(s12.id, 'step-new-1', 'into'); // 跨层移动
const diff = diffDocuments(store.published.doc, store.draft);
assert.ok(diff.changes.some((c) => c.kind === 'added' && c.title === '清洗器具'));
assert.ok(diff.changes.some((c) => c.kind === 'moved' && c.title === '记录编号'));
console.log('✓ 发布差异:', diff.changes.map((c) => `${c.kind}:${c.title}`).join(', '));

// 7) 修改条件解除引用后可删除
store.update(() => {
  s2.conditions[0].targetStepId = null;
});
res = store.deleteStep(s1.id);
assert.strictEqual(res.ok, true, '解除引用后应可删除');
console.log('✓ 解除引用后删除成功');

console.log('\n全部逻辑冒烟测试通过');

import { describe, expect, it } from 'vitest';
import { buildThreeWay } from './threeway';
import {
  buildMergedText,
  buildUnselectedList,
  initDecisions,
  isConflict,
  segmentChanged,
} from './merge';
import { SAMPLE_A, SAMPLE_B, SAMPLE_BASE } from './sample';

describe('示例合同端到端', () => {
  const model = buildThreeWay(SAMPLE_BASE, SAMPLE_A, SAMPLE_B);

  it('A稿调换条款顺序不产生误判', () => {
    // A 调换了第二、三条：不应出现整条款删除/新增
    const bad = model.segments.filter(
      (s) =>
        (s.a.status === 'deleted' && s.base !== null) ||
        (s.a.status === 'added' && s.b.status === 'same' && s.base === null && !s.a.text.includes('保密')),
    );
    expect(bad).toHaveLength(0);
    expect(model.rows).toHaveLength(7); // 标题 + 基线5条 + B新增保密条款
  });

  it('默认决定下导出与未选清单互补', () => {
    const decisions = initDecisions(model);
    const merged = buildMergedText(model, decisions);
    // A 独有的两处修改被自动采纳
    expect(merged).toContain('一百二十台');
    expect(merged).toContain('四十五日');
    // A、B 一致的付款修改被采纳
    expect(merged).toContain('三十日内支付全款');
    // B 独有的违约金修改被采纳
    expect(merged).toContain('百分之二十');
    // B 新增的保密条款被采纳
    expect(merged).toContain('保密');
    // 无冲突场景下未选清单为空
    expect(buildUnselectedList(model, decisions)).toHaveLength(0);
    expect(model.segments.filter(isConflict)).toHaveLength(0);
  });

  it('回退B的违约金修改后，清单与导出严格对应', () => {
    const decisions = initDecisions(model);
    const seg = model.segments.find(
      (s) => segmentChanged(s) && s.b.text.includes('百分之二十'),
    )!;
    decisions[seg.id] = { ...decisions[seg.id], choice: 'base', rationale: '维持原违约金比例' };
    const merged = buildMergedText(model, decisions);
    expect(merged).toContain('百分之十');
    expect(merged).not.toContain('百分之二十');
    const unselected = buildUnselectedList(model, decisions);
    expect(unselected).toHaveLength(1);
    expect(unselected[0].side).toBe('B');
    expect(unselected[0].rationale).toBe('维持原违约金比例');
  });
});

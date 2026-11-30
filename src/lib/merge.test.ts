import { describe, expect, it } from 'vitest';
import { buildThreeWay, type ThreeWayModel } from './threeway';
import {
  buildMergedText,
  buildUnselectedList,
  initDecisions,
  isConflict,
  resolveSegment,
  segmentChanged,
  type DecisionMap,
} from './merge';

const BASE = `第一条 合同标的
甲方向乙方采购办公设备一批。
设备清单见附件一。
第二条 交付时间
乙方应于合同签订后三十日内交付全部设备。
交付地点为甲方指定仓库。
第三条 付款方式
甲方应于验收合格后十五日内支付全款。
第四条 违约责任
任何一方违约应支付合同总额百分之十的违约金。`;

// 修改稿A：调换了第二、三条顺序，并修改了交付期限
const A_REORDERED = `第一条 合同标的
甲方向乙方采购办公设备一批。
设备清单见附件一。
第三条 付款方式
甲方应于验收合格后十五日内支付全款。
第二条 交付时间
乙方应于合同签订后四十五日内交付全部设备。
交付地点为甲方指定仓库。
第四条 违约责任
任何一方违约应支付合同总额百分之十的违约金。`;

// 修改稿B：只修改了违约金比例
const B_EDIT = `第一条 合同标的
甲方向乙方采购办公设备一批。
设备清单见附件一。
第二条 交付时间
乙方应于合同签订后三十日内交付全部设备。
交付地点为甲方指定仓库。
第三条 付款方式
甲方应于验收合格后十五日内支付全款。
第四条 违约责任
任何一方违约应支付合同总额百分之二十的违约金。`;

describe('条款调序容忍性', () => {
  it('条款顺序变化不会产生大范围的删除/新增误判', () => {
    const model = buildThreeWay(BASE, A_REORDERED, B_EDIT);
    const changed = model.segments.filter(segmentChanged);
    // 真实变更只有两处：交付期限（A）、违约金比例（B）
    expect(changed).toHaveLength(2);
    // 不存在整条款被误判删除/新增
    const deleted = model.segments.filter(
      (s) => s.a.status === 'deleted' || s.b.status === 'deleted',
    );
    expect(deleted).toHaveLength(0);
    const added = model.segments.filter((s) => s.a.status === 'added' || s.b.status === 'added');
    expect(added).toHaveLength(0);
    // 条款总数与基线一致
    expect(model.rows).toHaveLength(4);
  });

  it('调序后的修改仍能正确定位到对应条款', () => {
    const model = buildThreeWay(BASE, A_REORDERED, B_EDIT);
    const delivery = model.segments.find((s) => s.base?.includes('三十日内交付'));
    expect(delivery?.a.text).toContain('四十五日');
    expect(delivery?.b.status).toBe('same');
  });
});

function decidedModel(): { model: ThreeWayModel; decisions: DecisionMap } {
  const model = buildThreeWay(BASE, A_REORDERED, B_EDIT);
  const decisions = initDecisions(model);
  return { model, decisions };
}

describe('部分合并导出一致性', () => {
  it('只采纳A的修改：导出稿含A不含B，未选清单恰好列出B', () => {
    const { model, decisions } = decidedModel();
    const conflictFree = model.segments.filter(segmentChanged);
    // 仅采纳 A 的交付期限修改，B 的违约金修改回退基线
    for (const seg of conflictFree) {
      if (seg.a.status !== 'same') {
        decisions[seg.id] = { ...decisions[seg.id], choice: 'A', rationale: '交付期可放宽' };
      }
      if (seg.b.status !== 'same') {
        decisions[seg.id] = { ...decisions[seg.id], choice: 'base', rationale: '维持10%违约金' };
      }
    }
    const merged = buildMergedText(model, decisions);
    expect(merged).toContain('四十五日');
    expect(merged).toContain('百分之十');
    expect(merged).not.toContain('百分之二十');

    const unselected = buildUnselectedList(model, decisions);
    expect(unselected).toHaveLength(1);
    expect(unselected[0].side).toBe('B');
    expect(unselected[0].text).toContain('百分之二十');
    expect(unselected[0].rationale).toBe('维持10%违约金');
  });

  it('手动合并冲突：导出稿采用手动文本，A/B 双方修改均列入未选清单', () => {
    const base2 = `第一条 服务期限
服务期为一年。`;
    const a2 = `第一条 服务期限
服务期为两年。`;
    const b2 = `第一条 服务期限
服务期为三年。`;
    const model = buildThreeWay(base2, a2, b2);
    const seg = model.segments.find(segmentChanged)!;
    expect(isConflict(seg)).toBe(true);
    const decisions: DecisionMap = {
      [seg.id]: {
        choice: 'manual',
        manualText: '服务期为十八个月。',
        rationale: '双方折中',
        updatedAt: new Date().toISOString(),
      },
    };
    const merged = buildMergedText(model, decisions);
    expect(merged).toContain('十八个月');
    const unselected = buildUnselectedList(model, decisions);
    expect(unselected).toHaveLength(2);
    expect(unselected.map((u) => u.side).sort()).toEqual(['A', 'B']);
    expect(unselected.every((u) => u.rationale === '双方折中')).toBe(true);
  });

  it('未选清单与导出稿严格互补：每个变更要么在稿中要么在清单中', () => {
    const { model, decisions } = decidedModel();
    const merged = buildMergedText(model, decisions);
    const unselected = buildUnselectedList(model, decisions);
    for (const seg of model.segments.filter(segmentChanged)) {
      for (const side of ['A', 'B'] as const) {
        const content = side === 'A' ? seg.a : seg.b;
        if (content.status === 'same') continue;
        const adopted = resolveSegment(seg, decisions[seg.id]) === content.text;
        const listed = unselected.some((u) => u.segmentId === seg.id && u.side === side);
        expect(adopted).toBe(!listed);
        if (adopted && content.status !== 'deleted') {
          expect(merged).toContain(content.text);
        }
      }
    }
  });
});

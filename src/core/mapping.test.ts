import { describe, expect, it } from 'vitest';
import { buildEdges, deriveEvents } from './event-deriver';
import { mapBusinessRecords } from './mapping';
import type {
  BusinessRecord,
  ChangeEvent,
  DivisionRecord,
  ManualDecision,
} from './types';

/** 场景数据：覆盖撤县设区、同代码改名、一拆多、同名多代码、同代码多次变更 */
function fixture() {
  const history: DivisionRecord[] = [
    // 1990 快照
    { code: '512326', name: '武隆县', parentCode: '510000', year: 1990 },
    { code: '332603', name: '黄岩县', parentCode: '330000', year: 1990 },
    { code: '342601', name: '巢湖市', parentCode: '340000', year: 1990 },
    // 2005 快照
    { code: '500232', name: '武隆县', parentCode: '500000', year: 2005 },
    { code: '331003', name: '黄岩区', parentCode: '331000', year: 2005 },
    { code: '342601', name: '巢湖市', parentCode: '340000', year: 2005 },
  ];
  const current: DivisionRecord[] = [
    { code: '500156', name: '武隆区', parentCode: '500000', year: 2024 },
    { code: '331003', name: '黄岩区', parentCode: '331000', year: 2024 },
    { code: '340181', name: '巢湖市', parentCode: '340100', year: 2024 },
    { code: '340281', name: '无为市', parentCode: '340200', year: 2024 },
    { code: '331082', name: '临海市', parentCode: '331000', year: 2024 },
    { code: '340121', name: '长丰县', parentCode: '340100', year: 2024 },
    // 同名多代码：两个「朝阳区」
    { code: '110105', name: '朝阳区', parentCode: '110000', year: 2024 },
    { code: '220104', name: '朝阳区', parentCode: '220100', year: 2024 },
  ];
  const explicitEvents: ChangeEvent[] = [
    {
      year: 2011, oldCode: '342601', newCode: '340181',
      type: 'restructure', oldName: '巢湖市', newName: '巢湖市',
      reason: '原地级巢湖市撤销，居巢区改设县级巢湖市，划归合肥市', source: 'manual',
    },
    // 一拆多：旧黄岩县代码拆为两个后继
    {
      year: 1989, oldCode: '332603', newCode: '331003',
      type: 'split', oldName: '黄岩县', newName: '黄岩区',
      reason: '黄岩撤县设市后又设区，区域分置', source: 'manual',
    },
    {
      year: 1989, oldCode: '332603', newCode: '331082',
      type: 'split', oldName: '黄岩县', newName: '临海市',
      reason: '黄岩部分区域划入临海', source: 'manual',
    },
  ];
  const events = [...deriveEvents(history, current), ...explicitEvents];
  const edges = buildEdges(events);
  return { history, current, edges };
}

function biz(
  partial: Partial<BusinessRecord> & { originalCode: string },
): BusinessRecord {
  return {
    rowIndex: 1,
    name: '',
    parentCode: '',
    bizYear: null,
    raw: { 代码: partial.originalCode },
    ...partial,
  };
}

describe('归一引擎验收场景', () => {
  const { current, edges } = fixture();
  const run = (records: BusinessRecord[], decisions = new Map<string, ManualDecision>()) =>
    mapBusinessRecords(records, { current, edges, decisions });

  it('撤县设区 + 同代码多次变更：512326 沿两次变更归一到 500156', () => {
    const [result] = run([biz({ originalCode: '512326', name: '武隆县' })]);
    expect(result.status).toBe('mapped');
    expect(result.finalCode).toBe('500156');
    expect(result.finalName).toBe('武隆区');
    const eventKinds = result.evidence.filter((item) => item.kind === 'event');
    expect(eventKinds.length).toBe(2);
    expect(eventKinds.map((item) => item.newCode)).toEqual(['500232', '500156']);
  });

  it('同代码改名：331003 在现行表直接命中', () => {
    const [result] = run([biz({ originalCode: '331003' })]);
    expect(result.status).toBe('current');
    expect(result.finalCode).toBe('331003');
  });

  it('一拆多产生歧义，候选为两个后继代码', () => {
    const [result] = run([biz({ originalCode: '332603' })]);
    expect(result.status).toBe('ambiguous');
    expect(result.finalCode).toBe('');
    expect(result.candidates.map((item) => item.code).sort()).toEqual(['331003', '331082']);
  });

  it('同一名称多个代码：只有名称时朝阳区为歧义；带上级代码后唯一命中', () => {
    const [ambiguous] = run([biz({ originalCode: '', name: '朝阳区' })]);
    expect(ambiguous.status).toBe('ambiguous');
    expect(ambiguous.candidates).toHaveLength(2);

    const [resolved] = run([
      biz({ originalCode: '', name: '朝阳区', parentCode: '220100' }),
    ]);
    expect(resolved.status).toBe('mapped');
    expect(resolved.finalCode).toBe('220104');
  });

  it('显式事件表驱动的上下级关系变化：342601 → 340181', () => {
    const [result] = run([biz({ originalCode: '342601', name: '巢湖市' })]);
    expect(result.finalCode).toBe('340181');
    expect(result.status).toBe('mapped');
    expect(result.evidence.some((item) => item.source === 'manual')).toBe(true);
  });

  it('无法判定的代码标记 unresolved 并保留依据说明', () => {
    const [result] = run([biz({ originalCode: '999999' })]);
    expect(result.status).toBe('unresolved');
    expect(result.finalCode).toBe('');
    expect(result.evidence[0].kind).toBe('none');
  });

  it('人工决定覆盖自动结果并标记 manual', () => {
    const decisions = new Map<string, ManualDecision>([
      ['332603', {
        originalCode: '332603', finalCode: '331003', finalName: '黄岩区',
        note: '档案属地确认', decidedAt: '2026-12-01T00:00:00.000Z', applyToAll: true,
      }],
    ]);
    const [result] = run([biz({ originalCode: '332603' })], decisions);
    expect(result.status).toBe('manual');
    expect(result.finalCode).toBe('331003');
    expect(result.evidence[0].kind).toBe('manual');
  });

  it('快照推导：相邻快照自动生成 recode/restructure 事件', () => {
    const derived = deriveEvents(
      [{ code: '512326', name: '武隆县', parentCode: '510000', year: 1990 }],
      [{ code: '500232', name: '武隆县', parentCode: '500000', year: 2005 }],
    );
    expect(derived).toHaveLength(1);
    expect(derived[0].type).toBe('recode');
    expect(derived[0].oldCode).toBe('512326');
    expect(derived[0].newCode).toBe('500232');
  });
});

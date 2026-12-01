import { describe, expect, it } from 'vitest';
import { applyChain } from '../src/engine/transforms';
import { sampleInput } from '../src/data/sample';

const vocab = sampleInput.vocab;

describe('transforms', () => {
  it('trim + 全角转半角 + 数值化', () => {
    const r = applyChain(
      ' ３４ ',
      [{ kind: 'trim' }, { kind: 'fullToHalf' }, { kind: 'toNumber' }],
      vocab,
    );
    expect(r.error).toBeUndefined();
    expect(r.value).toBe('34');
    expect(r.steps).toHaveLength(3);
  });

  it('单位换算:克 -> kg', () => {
    const r = applyChain('500', [{ kind: 'unit', from: '克', to: 'kg' }], vocab);
    expect(r.value).toBe('0.5');
  });

  it('日期格式化:中文日期 -> ISO', () => {
    const r = applyChain('2024年3月5日', [{ kind: 'toDate', format: 'YYYY-MM-DD' }], vocab);
    expect(r.value).toBe('2024-03-05');
  });

  it('字典映射与不支持的换算报错', () => {
    const r = applyChain('男', [{ kind: 'map', dict: { 男: 'M', 女: 'F' } }], vocab);
    expect(r.value).toBe('M');
    const bad = applyChain('1', [{ kind: 'unit', from: 'kg', to: '个' }], vocab);
    expect(bad.error).toBeTruthy();
  });
});

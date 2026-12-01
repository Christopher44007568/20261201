import { describe, expect, it } from 'vitest';
import { checkContract } from '../src/lib/consistency';
import { parseContract } from '../src/lib/parser';
 
const SAMPLE = {
  body: [
    '合同总金额（不含税）为人民币1,000,000.00元（大写：壹佰万元整）。',
    '增值税率13%，税额为130,000.00元，价税合计为1,130,000.00元。',
  ].join('\n'),
  table: '项目 | 金额\n服务费 | ￥1,000,000.00元\n税额 | 130000.00元',
  attachment: '附件一：合同金额壹佰万元整，价税合计1,130,000元。',
};
 
describe('parseContract', () => {
  it('识别正文、表格、附件中的金额', () => {
    const { amounts } = parseContract(SAMPLE);
    const sections = new Set(amounts.map((a) => a.section));
    expect(sections).toEqual(new Set(['body', 'table', 'attachment']));
  });
 
  it('识别币种、税率与大小写写法', () => {
    const { amounts, taxRates } = parseContract(SAMPLE);
    expect(amounts.some((a) => a.currency === 'CNY')).toBe(true);
    expect(amounts.some((a) => a.kind === 'chinese-upper')).toBe(true);
    expect(amounts.some((a) => a.kind === 'arabic')).toBe(true);
    expect(taxRates.map((t) => t.rate)).toContain(0.13);
  });
 
  it('识别万元单位', () => {
    const { amounts } = parseContract({ body: '合同金额100万元', table: '', attachment: '' });
    expect(amounts[0].decimal).toBe('1000000');
  });
});
 
describe('checkContract 验收标准', () => {
  it('同一币种的小数格式差异不算金额变化', () => {
    const report = checkContract({
      body: '合同金额为人民币1,000,000.00元，合同金额1000000元，合同金额￥1,000,000.0元。',
      table: '',
      attachment: '',
    });
    const errors = report.issues.filter((i) => i.severity === 'error');
    expect(errors).toHaveLength(0);
    expect(report.issues.some((i) => i.code === 'FORMAT_ONLY_DIFF')).toBe(true);
  });
 
  it('同一金额的不同写法（大写 vs 数字）不一致时报差异', () => {
    const report = checkContract({
      body: '合同金额为人民币1,000,000.00元（大写：壹佰零壹万元整）。',
      table: '',
      attachment: '',
    });
    const mismatch = report.issues.find((i) => i.code === 'UPPERCASE_MISMATCH');
    expect(mismatch).toBeDefined();
    expect(mismatch!.message).toContain('1000000');
    expect(mismatch!.message).toContain('1010000');
  });
 
  it('修改主金额后依赖项重新校验', () => {
    // 原始文本自洽
    const before = checkContract(SAMPLE);
    expect(before.issues.some((i) => i.code === 'DEPENDENCY_STALE')).toBe(false);
 
    // 用户把主金额改为 2,000,000，正文税额/合计未同步 → 报依赖过期
    const after = checkContract(SAMPLE, {
      principalOverride: { decimal: '2000000', currency: 'CNY' },
    });
    const stale = after.issues.filter((i) => i.code === 'DEPENDENCY_STALE');
    expect(stale.length).toBeGreaterThanOrEqual(2); // 税额 + 价税合计
    expect(stale.some((i) => i.message.includes('2260000.00'))).toBe(true);
    expect(stale.some((i) => i.message.includes('260000.00'))).toBe(true);
  });
 
  it('依赖项与主金额联动一致时给出通过信息', () => {
    const report = checkContract(SAMPLE);
    expect(report.issues.some((i) => i.code === 'DEPENDENCY_OK')).toBe(true);
  });
 
  it('税率不一致时报错', () => {
    const report = checkContract({
      body: '本合同适用税率13%。',
      table: '',
      attachment: '附件：税率为9%。',
    });
    expect(report.issues.some((i) => i.code === 'TAX_RATE_MISMATCH')).toBe(true);
  });
});

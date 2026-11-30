import { describe, expect, it } from 'vitest';
import {
  chineseNumber,
  chineseYear,
  extractAmountsEn,
  extractAmountsZh,
  extractDatesEn,
  extractDatesZh,
  extractDefinitionsEn,
  extractDefinitionsZh,
  extractNumberingEn,
  extractNumberingZh,
} from './extract';

describe('chineseNumber', () => {
  it('parses common Chinese numerals', () => {
    expect(chineseNumber('十二')).toBe(12);
    expect(chineseNumber('一百二十')).toBe(120);
    expect(chineseNumber('壹佰贰拾万')).toBe(1_200_000);
    expect(chineseYear('二〇二六')).toBe(2026);
  });
});

describe('numbering', () => {
  it('extracts Chinese article numbers', () => {
    expect(extractNumberingZh('第三条 付款安排；第十二条 附则')).toEqual(['12', '3']);
  });
  it('extracts English article numbers', () => {
    expect(extractNumberingEn('Article 3 Payment; Article 12 Miscellaneous')).toEqual([
      '12',
      '3',
    ]);
  });
});

describe('amounts', () => {
  it('normalizes Chinese amounts including 万/亿 and uppercase', () => {
    expect(extractAmountsZh('服务费人民币1,200,000元（壹佰贰拾万元整）')).toEqual([
      '1200000',
    ]);
    expect(extractAmountsZh('赔偿不超过50万元')).toEqual(['500000']);
  });
  it('normalizes English amounts with scale words', () => {
    expect(extractAmountsEn('annual fee of RMB 1,000,000')).toEqual(['1000000']);
    expect(extractAmountsEn('cap of USD 0.5 million')).toEqual(['500000']);
  });
});

describe('dates', () => {
  it('normalizes Chinese dates', () => {
    expect(extractDatesZh('于二〇二六年三月一日前支付')).toEqual(['2026-03-01']);
    expect(extractDatesZh('自2026年1月15日起')).toEqual(['2026-01-15']);
  });
  it('normalizes English dates in multiple formats', () => {
    expect(extractDatesEn('before March 1, 2026')).toEqual(['2026-03-01']);
    expect(extractDatesEn('commence on 15 January 2026')).toEqual(['2026-01-15']);
    expect(extractDatesEn('dated 2026-09-30')).toEqual(['2026-09-30']);
  });
});

describe('definitions', () => {
  it('extracts quoted defined terms on both sides', () => {
    expect(extractDefinitionsZh('（以下简称“服务方”）')).toContain('服务方');
    expect(extractDefinitionsEn('(hereinafter referred to as the "Provider")')).toContain(
      'Provider',
    );
  });
});

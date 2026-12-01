import { describe, expect, it } from 'vitest';
import { normalizeDecimal, parseChineseAmount } from '../src/lib/chinese-numerals';
 
describe('parseChineseAmount', () => {
  it('解析大写整数', () => {
    expect(parseChineseAmount('壹佰万元整').decimal).toBe('1000000');
    expect(parseChineseAmount('壹佰贰拾叁万肆仟伍佰陆拾柒元捌角玖分').decimal).toBe('1234567.89');
    expect(parseChineseAmount('伍拾万元整').decimal).toBe('500000');
  });
 
  it('解析小写中文金额', () => {
    expect(parseChineseAmount('一百万元整').decimal).toBe('1000000');
    expect(parseChineseAmount('三万五千六百元').decimal).toBe('35600');
  });
 
  it('解析角分与亿', () => {
    expect(parseChineseAmount('捌角伍分').decimal).toBe('0.85');
    expect(parseChineseAmount('壹亿贰仟万元整').decimal).toBe('120000000');
  });
 
  it('非法输入返回 null', () => {
    expect(parseChineseAmount('').decimal).toBeNull();
    expect(parseChineseAmount('元').decimal).toBeNull();
  });
});
 
describe('normalizeDecimal', () => {
  it('小数格式差异归一', () => {
    expect(normalizeDecimal('100.00')).toBe('100');
    expect(normalizeDecimal('100.0')).toBe('100');
    expect(normalizeDecimal('0100.50')).toBe('100.5');
    expect(normalizeDecimal('100.500')).toBe('100.5');
  });
});

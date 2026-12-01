import { describe, expect, it } from 'vitest';
import {
  buildNormalizedMapping,
  compactText,
  cosineSimilarity,
  lcsSimilarity,
  normalizeText,
  paragraphFingerprint,
} from './textUtils';

describe('normalizeText', () => {
  it('折叠连续空白并统一标点', () => {
    expect(normalizeText('   hello  　world “x” ')).toBe('hello world "x"');
  });

  it('兼容 CRLF 换行', () => {
    expect(normalizeText('a\r\nb')).toBe('a\nb');
  });
});

describe('buildNormalizedMapping', () => {
  it('映射后的归一化串与 normalizeText 一致', () => {
    const input = '  接口 响应“时间” —— 200ms ';
    const mapping = buildNormalizedMapping(input);
    expect(mapping.normalized).toBe(normalizeText(input));
  });

  it('mapToOriginal 能还原字符在原文中的位置', () => {
    const input = 'a  b';
    const mapping = buildNormalizedMapping(input);
    expect(mapping.normalized).toBe('a b');
    expect(input[mapping.mapToOriginal[0]]).toBe('a');
    expect(input[mapping.mapToOriginal[1]]).toBe(' ');
    expect(input[mapping.mapToOriginal[2]]).toBe('b');
  });
});

describe('paragraphFingerprint', () => {
  it('相同文本指纹相似度为 1', () => {
    const a = paragraphFingerprint('批注迁移台本地数据');
    const b = paragraphFingerprint('批注迁移台本地数据');
    expect(cosineSimilarity(a, b)).toBeCloseTo(1, 5);
  });

  it('局部修订后仍保持较高相似度', () => {
    const a = paragraphFingerprint('接口响应时间应控制在200ms以内');
    const b = paragraphFingerprint('接口响应时间应控制在250ms以内并在弱网保持可用');
    expect(cosineSimilarity(a, b)).toBeGreaterThan(0.5);
  });
});

describe('lcsSimilarity', () => {
  it('完全相同为 1，完全不同趋近 0', () => {
    expect(lcsSimilarity('abc', 'abc')).toBe(1);
    expect(lcsSimilarity('abc', 'xyz')).toBe(0);
  });

  it('单字符编辑后仍有较高相似度', () => {
    expect(lcsSimilarity('200ms', '250ms')).toBeGreaterThan(0.6);
  });
});

describe('compactText', () => {
  it('移除全部空白并转小写', () => {
    expect(compactText(' Hello  World ')).toBe('helloworld');
  });
});

import { describe, expect, it } from 'vitest';
import type { ContractDoc, Rule } from './types';
import { parseSections } from './sections';
import { runRules } from './engine';

const text = `第一条 总则
本章用于约定合作背景与基本秩序，双方应本着诚信原则开展长期合作，任何安排都应遵守商业惯例并尊重彼此合理诉求。
守约方有权书面通知解除本合同，本条是合同终止情形。
任何一方不得随意终止合作，业务交接期内仍应履行保密义务与协助义务。`;

const doc: ContractDoc = {
  id: 'd',
  name: 't',
  text,
  sections: parseSections(text)
};

const baseRule = (context: Rule['context']): Rule => ({
  id: 'r1',
  name: '终止规则',
  enabled: true,
  priority: 10,
  fieldKey: 'termination',
  matchMode: 'keyword',
  patterns: ['终止'],
  captureGroup: 0,
  sectionRange: null,
  context,
  createdAt: 0,
  updatedAt: 0
});

describe('前后文条件', () => {
  it('前文窗口必须包含指定词才命中', () => {
    const withInclude = runRules(doc, [
      baseRule({ position: 'before', include: ['解除本合同'], exclude: [], windowChars: 20 })
    ]).hits;
    expect(withInclude.length).toBe(1);

    const impossible = runRules(doc, [
      baseRule({ position: 'before', include: ['不存在的词'], exclude: [], windowChars: 20 })
    ]).hits;
    expect(impossible.length).toBe(0);
  });

  it('窗口出现排除词则不命中', () => {
    const result = runRules(doc, [
      baseRule({ position: 'before', include: [], exclude: ['解除本合同'], windowChars: 10 })
    ]).hits;
    expect(result.every((hit) => !hit.snippet.includes('合同终止'))).toBe(true);
  });
});

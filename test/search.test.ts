import { describe, expect, it } from 'vitest';
import { SearchEngine, tokenize } from '../src/core/search';
import { generateLargeInputs } from '../src/core/sample';
import { rebuildCorpus } from '../src/core/rebuild';

describe('SearchEngine 倒排检索', () => {
  it('中文 bigram 与拉丁 token 均可命中', () => {
    const engine = new SearchEngine();
    engine.build([
      { id: 'a', text: '离线语料分段清单修复' },
      { id: 'b', text: 'corpus index rebuild offline' },
    ]);
    expect(engine.search('语料').map((hit) => hit.id)).toEqual(['a']);
    expect(engine.search('OFFLINE').map((hit) => hit.id)).toEqual(['b']);
    expect(engine.search('语料 不存在词')).toEqual([]);
  });

  it('tokenize 对 CJK 生成 unigram 与 bigram', () => {
    const tokens = tokenize('段落abc索引');
    expect(tokens).toContain('段');
    expect(tokens).toContain('段落');
    expect(tokens).toContain('abc');
    expect(tokens).toContain('索引');
  });

  it('十万段落下构建与检索保持可用', () => {
    const inputs = generateLargeInputs(100_000);
    const result = rebuildCorpus(inputs);
    expect(result.paragraphs).toHaveLength(100_000);

    const engine = new SearchEngine();
    const started = performance.now();
    engine.build(
      result.paragraphs.map((paragraph) => ({
        id: paragraph.id,
        text: `${paragraph.id} ${paragraph.text}`,
      })),
    );
    const buildMs = performance.now() - started;

    expect(engine.size).toBe(100_000);

    const queryStarted = performance.now();
    const hits = engine.search('分段 索引', 50);
    const queryMs = performance.now() - queryStarted;

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(50);
    // 性能护栏：构建 3 秒内、查询 200ms 内（宽松 CI 上限）。
    expect(buildMs).toBeLessThan(3000);
    expect(queryMs).toBeLessThan(200);
  });
});

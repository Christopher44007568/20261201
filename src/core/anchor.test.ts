import { describe, expect, it } from 'vitest';
import {
  createAnchor,
  reanchor,
  resolveAnchor,
  suggestRelocations,
} from './anchor';

const DOC = [
  '第一段落：审稿系统需要稳定的锚点定位能力。',
  '第二段落：编辑文档不应该让批注无声漂移。',
  '第三段落：失效批注必须显式提示并支持重新定位。',
  '第四段落：版本恢复后定位结果应当可以重复。',
].join('\n');

function anchorFor(text: string, quote: string) {
  const start = text.indexOf(quote);
  expect(start).toBeGreaterThanOrEqual(0);
  return createAnchor({ text, start, end: start + quote.length });
}

describe('resolveAnchor — 阶段 1：段落哈希命中', () => {
  it('文档未变时得到 exact', () => {
    const anchor = anchorFor(DOC, '稳定的锚点定位能力');
    const result = resolveAnchor(anchor, DOC);
    expect(result.state).toBe('exact');
    expect(result.range?.start).toBe(anchor.startOffset);
  });

  it('段前插入新段落时显式标记 paragraph-shifted，不静默漂移', () => {
    const anchor = anchorFor(DOC, '失效批注必须显式提示');
    const edited = ['新增的开头段落', ...DOC.split('\n')].join('\n');
    const result = resolveAnchor(anchor, edited);
    expect(result.state).toBe('paragraph-shifted');
    expect(edited.slice(result.range!.start, result.range!.end)).toBe(
      anchor.quote,
    );
    expect(result.range?.paragraphIndex).toBe(anchor.paragraphIndex + 1);
  });

  it('同段落前插入文本时标记 in-paragraph-shifted', () => {
    const anchor = anchorFor(DOC, '版本恢复后定位结果应当可以重复');
    const edited = DOC.replace(
      '第四段落：',
      '第四段落（已扩写）：',
    );
    const result = resolveAnchor(anchor, edited);
    expect(result.state).toBe('in-paragraph-shifted');
    expect(
      edited.slice(result.range!.start, result.range!.end),
    ).toBe(anchor.quote);
  });

  it('复制出两个相同段落时返回 ambiguous 与全部候选', () => {
    const anchor = anchorFor(DOC, '第二段落：编辑文档不应该让批注无声漂移。');
    const duplicated = `${DOC}\n第二段落：编辑文档不应该让批注无声漂移。`;
    const result = resolveAnchor(anchor, duplicated);
    expect(result.state).toBe('ambiguous');
    expect(result.range).toBeNull();
    expect(result.candidates.length).toBe(2);
  });
});

describe('resolveAnchor — 阶段 2/3：段落编辑与全局重定位', () => {
  it('段落被编辑但引文保留在相邻位置时仍可定位', () => {
    const anchor = anchorFor(DOC, '需要稳定的锚点定位能力');
    const edited = DOC.replace('审稿系统需要', '新的审稿平台需要');
    const result = resolveAnchor(anchor, edited);
    expect(['in-paragraph-shifted', 'relocated']).toContain(result.state);
    expect(
      edited.slice(result.range!.start, result.range!.end),
    ).toBe(anchor.quote);
  });

  it('引文整体移动到全新段落时唯一命中，标记 relocated', () => {
    const anchor = anchorFor(DOC, '支持重新定位');
    const moved = `${DOC.replace('并支持重新定位', '')}\n补充段落：这里支持重新定位。`;
    const result = resolveAnchor(anchor, moved);
    expect(result.state).toBe('relocated');
    expect(
      moved.slice(result.range!.start, result.range!.end),
    ).toBe(anchor.quote);
  });

  it('全文出现多处相同短引文且无上下文区分时返回 ambiguous', () => {
    const anchor = anchorFor(DOC, '锚点定位能力');
    const edited =
      DOC.replace(
        '审稿系统需要稳定的锚点定位能力。',
        '审稿系统改用了全新的引用机制。',
      ) + '\n第五段落：重复讨论锚点定位能力与锚点定位能力。';
    const result = resolveAnchor(anchor, edited);
    expect(result.state).toBe('ambiguous');
    expect(result.candidates.length).toBeGreaterThanOrEqual(2);
  });
});

describe('resolveAnchor — 阶段 4：失效与重定位', () => {
  it('被批注文本删除后得到 orphan 失效锚点', () => {
    const anchor = anchorFor(DOC, '稳定的锚点定位能力');
    const edited = DOC.replace('稳定的锚点定位能力', '可靠的引用机制');
    const result = resolveAnchor(anchor, edited);
    expect(result.state).toBe('orphan');
    expect(result.range).toBeNull();
  });

  it('人工 reanchor 后在新文档上得到 exact，且保留原 id', () => {
    const anchor = anchorFor(DOC, '稳定的锚点定位能力');
    const edited = DOC.replace(
      '稳定的锚点定位能力',
      '可靠的引用与定位机制',
    );
    const orphaned = resolveAnchor(anchor, edited);
    expect(orphaned.state).toBe('orphan');

    const newQuote = '可靠的引用与定位机制';
    const start = edited.indexOf(newQuote);
    const next = reanchor(anchor, edited, {
      start,
      end: start + newQuote.length,
    });
    expect(next.id).toBe(anchor.id);
    expect(next.quote).toBe(newQuote);
    const resolved = resolveAnchor(next, edited);
    expect(resolved.state).toBe('exact');
  });

  it('失效后给出相似段落候选用于重新定位', () => {
    const anchor = anchorFor(DOC, '第三段落：失效批注必须显式提示并支持重新定位。');
    const edited = DOC.replace(
      '第三段落：失效批注必须显式提示并支持重新定位。',
      '第三段落：失效的批注需要明确提示并且可以重新锚定。',
    );
    expect(resolveAnchor(anchor, edited).state).toBe('orphan');
    const suggestions = suggestRelocations(anchor, edited);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]!.preview).toContain('重新锚定');
  });
});

describe('可重复性', () => {
  it('同一锚点与同一文本解析结果逐字节一致（幂等）', () => {
    const anchor = anchorFor(DOC, '批注');
    const edited = `${DOC}\n第五段落：再次提到批注与批注。`;
    const first = JSON.stringify(resolveAnchor(anchor, edited));
    for (let i = 0; i < 5; i += 1) {
      expect(JSON.stringify(resolveAnchor(anchor, edited))).toBe(first);
    }
  });

  it('恢复到旧版本文本时，批注重新获得 exact 定位', () => {
    const anchor = anchorFor(DOC, '稳定的锚点定位能力');
    const edited = DOC.replace('稳定的锚点定位能力', '可靠的引用机制');
    expect(resolveAnchor(anchor, edited).state).toBe('orphan');
    const restored = resolveAnchor(anchor, DOC);
    expect(restored.state).toBe('exact');
    expect(restored.range?.start).toBe(anchor.startOffset);
  });
});

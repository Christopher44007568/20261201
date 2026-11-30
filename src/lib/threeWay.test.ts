import { describe, expect, it } from 'vitest';
import { alignThreeWays } from './threeWay';
import { splitParagraphs } from './text';

describe('alignThreeWays', () => {
  it('每个版本的每个段落都恰好出现一次', () => {
    const v1 = splitParagraphs('甲\n\n乙\n\n丙');
    const v2 = splitParagraphs('丙\n\n甲改了一点内容\n\n丁');
    const v3 = splitParagraphs('丁\n\n丙\n\n甲改了一点内容再调整\n\n戊');
    const { rows } = alignThreeWays(v1, v2, v3);

    const count = (selector: (row: (typeof rows)[number]) => unknown) =>
      rows.filter((row) => selector(row) !== null).length;
    expect(count((row) => row.v1)).toBe(3);
    expect(count((row) => row.v2)).toBe(3);
    expect(count((row) => row.v3)).toBe(4);

    const v1Indices = rows.filter((row) => row.v1).map((row) => row.v1?.index);
    const v2Indices = rows.filter((row) => row.v2).map((row) => row.v2?.index);
    const v3Indices = rows.filter((row) => row.v3).map((row) => row.v3?.index);
    expect(new Set(v1Indices).size).toBe(v1Indices.length);
    expect(new Set(v2Indices).size).toBe(v2Indices.length);
    expect(new Set(v3Indices).size).toBe(v3Indices.length);
  });

  it('移动段落跨三版本仍保持配对', () => {
    const v1 = splitParagraphs('第一段保持不动\n\n第二段也保持原样');
    const v2 = splitParagraphs('第二段也保持原样\n\n第一段保持不动');
    const v3 = splitParagraphs('第二段也保持原样\n\n第一段保持不动');
    const { rows } = alignThreeWays(v1, v2, v3);

    const movedRow = rows.find(
      (row) => row.change12 === 'moved' && row.change23 === 'same'
    );
    expect(movedRow).toBeDefined();
    expect(movedRow?.v1).not.toBeNull();
    expect(movedRow?.v2).not.toBeNull();
    expect(movedRow?.v3).not.toBeNull();
  });
});

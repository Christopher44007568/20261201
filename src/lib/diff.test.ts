import { describe, expect, it } from "vitest";
import {
  buildDisplayModel,
  getVisibleRowRange,
  splitInlineDiff,
} from "./diff";
import { createSampleDocument, getDocumentStats } from "./sample-document";

describe("policy comparison model", () => {
  it("generates more than 200,000 characters per version", () => {
    const document = createSampleDocument();
    const stats = getDocumentStats(document);

    expect(stats.paragraphs).toBe(2420);
    expect(stats.leftChars).toBeGreaterThan(200_000);
    expect(stats.rightChars).toBeGreaterThan(200_000);
    expect(stats.changed).toBeGreaterThan(50);
  });

  it("keeps an off-screen edit and diff state after a JSON round trip", () => {
    const document = createSampleDocument();
    const targetIndex = 1499;
    const marker = "【本地验收标记】";
    document.paragraphs[targetIndex] = {
      ...document.paragraphs[targetIndex],
      right: document.paragraphs[targetIndex].right + marker,
    };

    const restored = JSON.parse(JSON.stringify(document));
    expect(restored.paragraphs[targetIndex].right).toContain(marker);
    expect(getDocumentStats(restored).changed).toBe(
      getDocumentStats(document).changed,
    );
  });

  it("folds unchanged runs and reveals them on demand", () => {
    const { paragraphs } = createSampleDocument();
    const collapsed = buildDisplayModel(paragraphs, {
      foldSame: true,
      diffOnly: false,
      revealedFolds: new Set(),
    });
    expect(collapsed.foldGroups.length).toBeGreaterThan(0);
    expect(collapsed.rows.some((row) => row.kind === "fold")).toBe(true);
    expect(collapsed.totalHeight).toBeLessThan(paragraphs.length * 140);

    const revealed = buildDisplayModel(paragraphs, {
      foldSame: true,
      diffOnly: false,
      revealedFolds: new Set(collapsed.foldGroups.map((group) => group.id)),
    });
    expect(revealed.rows.filter((row) => row.kind === "fold")).toHaveLength(0);
    expect(revealed.rows).toHaveLength(paragraphs.length);
  });
});

describe("virtualization helpers", () => {
  it("returns only the visible slice plus overscan", () => {
    const { paragraphs } = createSampleDocument();
    const model = buildDisplayModel(paragraphs, {
      foldSame: false,
      diffOnly: false,
      revealedFolds: new Set(),
    });
    const range = getVisibleRowRange(model.rows, 14_000, 640, 3);
    const visible = model.rows.slice(range.start, range.end);

    expect(visible.length).toBeLessThan(15);
    expect(visible[0].top).toBeLessThan(14_000 + 640);
    expect(visible.at(-1)!.top + visible.at(-1)!.height).toBeGreaterThan(14_000);
  });

  it("marks only the changed section of a paragraph pair", () => {
    const left = "政策文本的相同前缀，旧内容，相同后缀。";
    const right = "政策文本的相同前缀，更新后的内容，相同后缀。";
    const result = splitInlineDiff(left, right);

    expect(result.leftParts.some((part) => part.changed)).toBe(true);
    expect(result.rightParts.some((part) => part.changed)).toBe(true);
    expect(result.leftParts[0].text).toContain("政策文本的相同前缀");
    expect(result.leftParts.at(-1)!.text).toContain("相同后缀");
  });
});

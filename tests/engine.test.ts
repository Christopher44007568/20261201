import { describe, expect, it } from "vitest";
import { createFilePreview, ruleFingerprint } from "../src/engine";
import type { ReplacementRule, TextFile } from "../src/types";

const baseRule: ReplacementRule = {
  mode: "literal",
  find: "晨光",
  replace: "远山",
  caseSensitive: true,
  multiline: false,
  dotAll: false,
  contextEnabled: false,
  contextBefore: "",
  contextAfter: "",
};

function file(content: string): TextFile {
  return {
    id: "file-1",
    name: "note.txt",
    path: "notes/note.txt",
    content,
    size: content.length,
    source: "upload",
    appliedRules: [],
  };
}

describe("replacement engine", () => {
  it("replaces every literal occurrence and treats replacement as plain text", () => {
    const preview = createFilePreview(
      file("晨光晨光 $1"),
      { ...baseRule, replace: "[$1]" },
    );

    expect(preview.matches).toHaveLength(2);
    expect(preview.contentAfter).toBe("[$1][$1] $1");
  });

  it("supports regex capture groups and named groups", () => {
    const preview = createFilePreview(file("晨光计划 晨光档案"), {
      ...baseRule,
      mode: "regex",
      find: "晨光(?<name>计划|档案)",
      replace: "远山$<name>",
    });

    expect(preview.matches.map((match) => match.replacement)).toEqual([
      "远山计划",
      "远山档案",
    ]);
    expect(preview.contentAfter).toBe("远山计划 远山档案");
  });

  it("only matches when both surrounding contexts are present", () => {
    const content = "发布：晨光。\n关于晨光。\n发布：晨光。";
    const preview = createFilePreview(file(content), {
      ...baseRule,
      contextEnabled: true,
      contextBefore: "发布：",
      contextAfter: "。",
    });

    expect(preview.matches).toHaveLength(2);
    expect(preview.contentAfter).toBe(
      "发布：远山。\n关于晨光。\n发布：远山。",
    );
  });

  it("escapes context characters before composing the matcher", () => {
    const preview = createFilePreview(file("[(晨光)] [(测试)]"), {
      ...baseRule,
      contextEnabled: true,
      contextBefore: "[(",
      contextAfter: ")]",
    });

    expect(preview.matches).toHaveLength(1);
    expect(preview.contentAfter).toBe("[(远山)] [(测试)]");
  });

  it("skips a rule that already produced the current content", () => {
    const rule = { ...baseRule, find: "晨光", replace: "[晨光]" };
    const original = file("晨光计划");
    const first = createFilePreview(original, rule);
    const applied = {
      ...original,
      content: first.contentAfter,
      appliedRules: [
        {
          fingerprint: ruleFingerprint(rule),
          afterContent: first.contentAfter,
          label: "test",
          appliedAt: 1,
        },
      ],
    };
    const second = createFilePreview(applied, rule);

    expect(first.contentAfter).toBe("[晨光]计划");
    expect(second.applied).toBe(true);
    expect(second.matches).toHaveLength(0);
    expect(second.contentAfter).toBe("[晨光]计划");
  });

  it("does not treat a different rule as already applied", () => {
    const firstRule = { ...baseRule, replace: "远山" };
    const original = file("晨光计划");
    const first = createFilePreview(original, firstRule);
    const next = createFilePreview(
      {
        ...original,
        content: first.contentAfter,
        appliedRules: [
          {
            fingerprint: ruleFingerprint(firstRule),
            afterContent: first.contentAfter,
            label: "test",
            appliedAt: 1,
          },
        ],
      },
      {
        ...firstRule,
        find: "远山",
        replace: "山",
        contextEnabled: true,
        contextAfter: "计划",
      },
    );

    expect(next.applied).toBe(false);
    expect(next.matches).toHaveLength(1);
  });
});

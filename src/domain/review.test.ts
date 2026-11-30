import { describe, expect, it } from "vitest";
import { createSeedState } from "./index";
import {
  buildExportReport,
  mergeOpinionGroups,
  resolveAllAnchors,
  resolveAnnotation,
  splitOpinionGroup,
} from "./review";
import type { WorkspaceState } from "../types";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function stateWithParagraph(
  text: string,
  paragraphId = "para-02",
): WorkspaceState {
  const state = createSeedState();
  state.document.paragraphs = state.document.paragraphs.map((paragraph) =>
    paragraph.id === paragraphId ? { ...paragraph, text } : paragraph,
  );
  return state;
}

describe("anchor resolution", () => {
  it("relocates annotations when paragraphs are batch moved to another section", () => {
    const state = createSeedState();
    state.document.paragraphs = state.document.paragraphs.map((paragraph) =>
      ["para-01", "para-02"].includes(paragraph.id)
        ? {
            ...paragraph,
            sectionId: "section-discussion",
            order: paragraph.id === "para-01" ? 4 : 5,
          }
        : paragraph,
    );
    const next = resolveAllAnchors(state, "2026-12-01T10:00:00.000Z");
    const moved = next.annotations.filter((annotation) =>
      ["annotation-01", "annotation-02", "annotation-12"].includes(
        annotation.id,
      ),
    );

    expect(moved).toHaveLength(3);
    expect(moved.every((annotation) => annotation.anchorStatus === "relocated")).toBe(
      true,
    );
    expect(moved.every((annotation) => annotation.anchorNote.includes("段落已移至"))).toBe(
      true,
    );
    expect(
      next.annotations.find((annotation) => annotation.id === "annotation-11")
        ?.anchorStatus,
    ).toBe("invalid");
  });

  it("marks annotations invalid when the quoted text is removed", () => {
    const state = stateWithParagraph(
      "既有研究多从多个维度评价慢行环境，但对不同群体使用能力的讨论仍显不足。",
    );
    const annotation = state.annotations.find(
      (item) => item.id === "annotation-01",
    );
    expect(annotation).toBeDefined();
    const resolved = resolveAnnotation(
      annotation!,
      state.document,
      "2026-12-01T10:00:00.000Z",
    );

    expect(resolved.anchorStatus).toBe("invalid");
    expect(resolved.anchorNote).toContain("人工复核");
    expect(resolved.quote).toBe("通达性、安全性与舒适性三个维度");
  });

  it("fuzzy relocates a lightly edited quote without changing the original wording", () => {
    const state = stateWithParagraph(
      "既有研究多从通达性、安全性与舒适度三个维度评价慢行环境，但对不同群体使用能力的讨论仍显不足。",
    );
    const annotation = state.annotations.find(
      (item) => item.id === "annotation-01",
    );
    const resolved = resolveAnnotation(
      annotation!,
      state.document,
      "2026-12-01T10:00:00.000Z",
    );

    expect(resolved.anchorStatus).toBe("relocated");
    expect(resolved.anchorNote).toContain("模糊重定位");
    expect(resolved.anchor.resolvedText).toContain("舒适度");
    expect(resolved.quote).toBe("通达性、安全性与舒适性三个维度");
  });
});

describe("opinion group operations", () => {
  it("merges a large batch while preserving every source and invalidation state", () => {
    const state = createSeedState();
    const next = mergeOpinionGroups(state, {
      groupIds: state.groups.map((group) => group.id),
      title: "全部意见合并",
      summary: "批量合并验收",
      tags: ["全部"],
    });
    const memberIds = next.groups.flatMap((group) =>
      group.members.map((member) => member.annotationId),
    );

    expect(next.groups).toHaveLength(1);
    expect(new Set(memberIds).size).toBe(12);
    expect(memberIds).toHaveLength(12);
    expect(next.archive).toHaveLength(8);
    expect(next.decisions[0].type).toBe("merge");
    expect(
      next.groups[0].members.find(
        (member) => member.annotationId === "annotation-11",
      )?.anchorStatus,
    ).toBe("invalid");
  });

  it("restores the exact prior state after undoing an in-memory batch merge snapshot", () => {
    const state = createSeedState();
    const snapshot = clone(state);
    const merged = mergeOpinionGroups(state, {
      groupIds: state.groups.map((group) => group.id),
      title: "大规模合并",
      summary: "",
      tags: [],
    });
    expect(merged.groups).toHaveLength(1);
    expect(clone(snapshot).groups).toHaveLength(8);
    expect(clone(snapshot).groups.flatMap((group) => group.members)).toHaveLength(
      12,
    );
  });

  it("splits a group without losing members", () => {
    const state = createSeedState();
    const next = splitOpinionGroup(state, {
      groupId: "group-01",
      memberIds: ["annotation-02"],
      title: "公平性措辞单独处理",
      summary: "",
    });
    const allMembers = next.groups.flatMap((group) =>
      group.members.map((member) => member.annotationId),
    );
    const original = next.groups.find((group) => group.id === "group-01");
    const split = next.groups.find((group) =>
      group.title.includes("公平性措辞"),
    );

    expect(next.groups).toHaveLength(9);
    expect(new Set(allMembers).size).toBe(12);
    expect(allMembers).toHaveLength(12);
    expect(original?.members).toHaveLength(1);
    expect(split?.members).toHaveLength(1);
    expect(next.archive.at(-1)?.snapshot.members).toHaveLength(2);
  });
});

describe("export consistency", () => {
  it("keeps the unmerged count aligned with the exported item list", () => {
    const state = createSeedState();
    const next = mergeOpinionGroups(state, {
      groupIds: ["group-04", "group-05"],
      title: "合并后的提炼意见",
      summary: "",
      tags: ["提炼"],
    });
    const report = buildExportReport(next, "2026-12-01T10:00:00.000Z");

    expect(report.totals.unmergedGroups).toBe(report.unmergedGroups.length);
    expect(report.validation.unmergedCountMatches).toBe(true);
    expect(report.validation.memberConservation).toBe(true);
    expect(report.validation.activeMemberCount).toBe(12);
    expect(report.validation.annotatedSourceCount).toBe(12);
  });

  it("stays consistent after all groups are merged into one", () => {
    const state = createSeedState();
    const next = mergeOpinionGroups(state, {
      groupIds: state.groups.map((group) => group.id),
      title: "完整汇总",
      summary: "所有意见合并为一组",
      tags: [],
    });
    const report = buildExportReport(next, "2026-12-01T10:00:00.000Z");

    expect(report.totals.unmergedGroups).toBe(0);
    expect(report.unmergedGroups).toHaveLength(0);
    expect(report.validation.unmergedCountMatches).toBe(true);
    expect(report.validation.memberConservation).toBe(true);
    expect(report.groups[0].memberCount).toBe(12);
  });
});

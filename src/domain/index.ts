import {
  REVIEWERS,
  SEED_DOCUMENT,
  createSeedAnnotations,
  createSeedGroups,
} from "../data/seed";
import type { WorkspaceState } from "../types";
import { resolveAllAnchors } from "./review";

export * from "./review";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createSeedState(): WorkspaceState {
  const annotations = createSeedAnnotations();
  const groups = createSeedGroups(annotations);
  const at = "2026-12-01T09:18:00.000Z";
  const state: WorkspaceState = {
    schemaVersion: 1,
    document: clone(SEED_DOCUMENT),
    reviewers: clone(REVIEWERS),
    annotations,
    groups,
    archive: [],
    decisions: [
      {
        id: "decision-seed-import",
        type: "import",
        title: "导入 4 位审稿人的 12 条批注",
        at: "2026-11-30T09:04:00.000Z",
        groupIds: groups.map((group) => group.id),
        memberIds: annotations.map((annotation) => annotation.id),
        detail: "按主题标签与引用位置建立初始意见组，保留全部原始表述。",
      },
    ],
    nextGroupNumber: groups.length + 1,
    updatedAt: at,
  };
  return resolveAllAnchors(state, at);
}

import type { DocVersion } from "../types.js";

export type VersionMap = ReadonlyMap<string, DocVersion>;

/** 按 ID 建立版本索引。 */
export function buildVersionMap(versions: readonly DocVersion[]): VersionMap {
  return new Map(versions.map((version) => [version.id, version]));
}

/** 沿 parentId 向上收集祖先 ID（含自身），遇到环或悬空父链时停止。 */
export function ancestorIds(
  startId: string,
  versionMap: VersionMap,
): Set<string> {
  const result = new Set<string>();
  let currentId: string | null = startId;
  while (currentId !== null) {
    if (result.has(currentId)) {
      break;
    }
    result.add(currentId);
    const current = versionMap.get(currentId);
    if (!current) {
      break;
    }
    currentId = current.parentId;
  }
  return result;
}

/** candidate 是否为 target 本身或其祖先。 */
export function isAncestorOrSelf(
  candidateId: string,
  targetId: string,
  versionMap: VersionMap,
): boolean {
  return ancestorIds(targetId, versionMap).has(candidateId);
}

/** 版本链中是否存在祖先环（防御性检查，正常数据不应出现）。 */
export function hasCycle(versionMap: VersionMap): boolean {
  const visited = new Set<string>();
  for (const startId of versionMap.keys()) {
    if (visited.has(startId)) {
      continue;
    }
    const path = new Set<string>();
    let currentId: string | null = startId;
    while (currentId !== null) {
      if (path.has(currentId)) {
        return true;
      }
      if (visited.has(currentId)) {
        break;
      }
      path.add(currentId);
      const current = versionMap.get(currentId);
      if (!current) {
        break;
      }
      currentId = current.parentId;
    }
    path.forEach((id) => visited.add(id));
  }
  return false;
}

/**
 * 同一文档两个存活版本之间的祖先关系。
 * - ancestor：a 是 b 的祖先；
 * - descendant：a 是 b 的后代；
 * - same：同一版本；
 * - divergent：互不为祖先（分支分叉）；
 * - unrelated：文档不同。
 */
export type LineageRelation =
  | "same"
  | "ancestor"
  | "descendant"
  | "divergent"
  | "unrelated";

export function relate(
  a: DocVersion,
  b: DocVersion,
  versionMap: VersionMap,
): LineageRelation {
  if (a.docId !== b.docId) {
    return "unrelated";
  }
  if (a.id === b.id) {
    return "same";
  }
  if (isAncestorOrSelf(a.id, b.id, versionMap)) {
    return "ancestor";
  }
  if (isAncestorOrSelf(b.id, a.id, versionMap)) {
    return "descendant";
  }
  return "divergent";
}

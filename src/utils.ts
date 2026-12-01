import type { Tag, Workspace } from "./types";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function pluralize(count: number, unit: string): string {
  return `${count} ${unit}`;
}

export function deepClone<T>(value: T): T {
  return structuredClone(value);
}

export function tagMap(tags: Tag[]): Map<string, Tag> {
  return new Map(tags.map((tag) => [tag.id, tag]));
}

export function childrenOf(tags: Tag[], parentId: string | null): Tag[] {
  return tags.filter((tag) => tag.parentId === parentId);
}

export function descendantsOf(tags: Tag[], tagId: string): Tag[] {
  const result: Tag[] = [];
  const visited = new Set<string>();
  const visit = (parentId: string): void => {
    for (const tag of tags) {
      if (tag.parentId !== parentId) continue;
      if (visited.has(tag.id)) continue;
      visited.add(tag.id);
      result.push(tag);
      visit(tag.id);
    }
  };
  visit(tagId);
  return result;
}

export function isDescendant(tags: Tag[], ancestorId: string, candidateId: string): boolean {
  let current = tags.find((tag) => tag.id === candidateId);
  const seen = new Set<string>();
  while (current?.parentId) {
    if (seen.has(current.parentId)) return false;
    seen.add(current.parentId);
    if (current.parentId === ancestorId) return true;
    current = tags.find((tag) => tag.id === current?.parentId);
  }
  return false;
}

export function tagPath(tags: Tag[], tagId: string): Tag[] {
  const map = tagMap(tags);
  const result: Tag[] = [];
  const seen = new Set<string>();
  let current = map.get(tagId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    result.unshift(current);
    current = current.parentId ? map.get(current.parentId) : undefined;
  }
  return result;
}

export function findCycles(tags: Tag[]): string[][] {
  const map = tagMap(tags);
  const cycles: string[][] = [];
  const globalSeen = new Set<string>();

  for (const tag of tags) {
    const path: string[] = [];
    const index = new Map<string, number>();
    let current: Tag | undefined = tag;
    while (current) {
      if (index.has(current.id)) {
        const cycle = path.slice(index.get(current.id));
        const key = [...cycle].sort().join("|");
        if (!cycles.some((item) => [...item].sort().join("|") === key)) {
          cycles.push(cycle.map((id) => map.get(id)?.name ?? id));
        }
        break;
      }
      if (globalSeen.has(current.id)) break;
      index.set(current.id, path.length);
      path.push(current.id);
      current = current.parentId ? map.get(current.parentId) : undefined;
    }
    path.forEach((id) => globalSeen.add(id));
  }
  return cycles;
}

export function validTagIds(workspace: Workspace, tagIds: string[]): string[] {
  const known = new Set(workspace.tags.map((tag) => tag.id));
  return [...new Set(tagIds.filter((id) => known.has(id)))];
}

export function nextAnnotationLabel(workspace: Workspace): string {
  const max = workspace.annotations.reduce((value, annotation) => {
    const number = Number(annotation.label.match(/\d+/)?.[0] ?? 0);
    return Math.max(value, number);
  }, 0);
  return `批注 ${String(max + 1).padStart(2, "0")}`;
}

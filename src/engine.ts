import type {
  ChangeEntry,
  SourceSnippet,
  ValidationIssue,
  VersionRule,
  WorkspaceCore,
} from "./types";
import { normalizeRef } from "./util";

const TYPE_ORDER = [
  "Added",
  "Changed",
  "Fixed",
  "Removed",
  "Security",
  "Deprecated",
];

export interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

export function parseSemver(label: string): Semver | null {
  const match = label
    .trim()
    .match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? "",
  };
}

export function compareSemver(a: string, b: string): number {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (!left || !right) return 0;
  const core =
    left.major - right.major ||
    left.minor - right.minor ||
    left.patch - right.patch;
  if (core !== 0) return core;
  if (!left.prerelease && right.prerelease) return 1;
  if (left.prerelease && !right.prerelease) return -1;
  return left.prerelease.localeCompare(right.prerelease);
}

export function sortVersionsNewestFirst(
  versions: VersionRule[],
): VersionRule[] {
  return versions
    .map((version, index) => ({ version, index }))
    .sort((a, b) => {
      const semver = compareSemver(b.version.label, a.version.label);
      if (semver !== 0) return semver;
      const date = b.version.date.localeCompare(a.version.date);
      if (date !== 0) return date;
      return a.index - b.index;
    })
    .map(({ version }) => version);
}

export function allEntries(core: WorkspaceCore): ChangeEntry[] {
  return core.snippets.flatMap((snippet) => snippet.entries);
}

export function activeEntries(core: WorkspaceCore): ChangeEntry[] {
  return allEntries(core).filter(
    (entry) => !entry.excluded && Boolean(entry.versionId),
  );
}

export function findEntry(
  core: WorkspaceCore,
  entryId: string,
): ChangeEntry | undefined {
  return allEntries(core).find((entry) => entry.id === entryId);
}

export function findSnippet(
  core: WorkspaceCore,
  snippetId: string,
): SourceSnippet | undefined {
  return core.snippets.find((snippet) => snippet.id === snippetId);
}

export function versionLabel(
  core: WorkspaceCore,
  versionId: string | null,
): string {
  if (!versionId) return "未归版本";
  return (
    core.versions.find((version) => version.id === versionId)?.label ??
    "未知版本"
  );
}

function issue(
  id: string,
  severity: ValidationIssue["severity"],
  code: ValidationIssue["code"],
  title: string,
  message: string,
  values: Partial<Omit<ValidationIssue, "id" | "severity" | "code" | "title" | "message">> = {},
): ValidationIssue {
  return {
    id,
    severity,
    code,
    title,
    message,
    entryIds: values.entryIds ?? [],
    versionIds: values.versionIds ?? [],
    snippetIds: values.snippetIds ?? [],
    suggestion: values.suggestion ?? "",
  };
}

function validateVersionRules(core: WorkspaceCore): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seenLabels = new Map<string, string>();

  core.versions.forEach((version, index) => {
    if (!parseSemver(version.label)) {
      issues.push(
        issue(
          `version-invalid-${version.id}`,
          "blocker",
          "VERSION_INVALID",
          "版本号格式无效",
          `${version.label} 不是有效的语义化版本号（需为 major.minor.patch）。`,
          {
            versionIds: [version.id],
            suggestion: "在版本规则中改为例如 2.0.0 的 SemVer 格式。",
          },
        ),
      );
    }
    const existing = seenLabels.get(version.label);
    if (existing) {
      issues.push(
        issue(
          `version-duplicate-${version.label}`,
          "blocker",
          "VERSION_DUPLICATE",
          "版本号重复",
          `${version.label} 在版本规则中出现多次，无法确定归并目标。`,
          {
            versionIds: [existing, version.id],
            suggestion: "删除重复的版本行后重新应用。",
          },
        ),
      );
    } else {
      seenLabels.set(version.label, version.id);
    }

    const next = core.versions[index + 1];
    if (!next) return;
    const problems: string[] = [];
    if (
      parseSemver(version.label) &&
      parseSemver(next.label) &&
      compareSemver(version.label, next.label) <= 0
    ) {
      problems.push("版本号不是严格降序");
    }
    if (
      version.date &&
      next.date &&
      Date.parse(version.date) < Date.parse(next.date)
    ) {
      problems.push("发布日期晚于下一条");
    }
    if (problems.length > 0) {
      issues.push(
        issue(
          `version-order-${version.id}-${next.id}`,
          "blocker",
          "VERSION_ORDER",
          "版本顺序不合法",
          `${version.label} 排在 ${next.label} 之前，但${problems.join("，且")}。`,
          {
            versionIds: [version.id, next.id],
            suggestion: "使用“按版本号重排”或手动上移/下移版本规则。",
          },
        ),
      );
    }
  });

  return issues;
}

function validateReferences(core: WorkspaceCore): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const byReference = new Map<string, ChangeEntry[]>();

  for (const entry of activeEntries(core)) {
    const key = normalizeRef(entry.reference);
    if (!key) continue;
    const group = byReference.get(key) ?? [];
    group.push(entry);
    byReference.set(key, group);
  }

  for (const [reference, entries] of byReference) {
    if (entries.length < 2) continue;
    const versions = [
      ...new Set(entries.map((entry) => entry.versionId ?? "")),
    ].filter(Boolean);
    const labels = versions.map((id) => versionLabel(core, id));
    const entryIds = entries.map((entry) => entry.id);
    const snippetIds = [...new Set(entries.map((entry) => entry.snippetId))];
    if (versions.length > 1) {
      issues.push(
        issue(
          `cross-reference-${reference}`,
          "blocker",
          "CROSS_VERSION_REFERENCE",
          "同一引用跨越多个版本",
          `#${reference} 同时出现在 ${labels.join("、")} 的 ${entries.length} 条变更中。一个引用只能发布一次。`,
          {
            entryIds,
            versionIds: versions,
            snippetIds,
            suggestion: "选择一个版本保留该引用，其余条目将被明确排除并保留审计记录。",
          },
        ),
      );
    } else {
      issues.push(
        issue(
          `duplicate-reference-${reference}`,
          "blocker",
          "DUPLICATE_REFERENCE",
          "同一版本内引用重复",
          `#${reference} 在 ${labels[0]} 中出现 ${entries.length} 次，发布结果会产生重复条目。`,
          {
            entryIds,
            versionIds: versions,
            snippetIds,
            suggestion: "保留一条，其余标记为重复来源。",
          },
        ),
      );
    }
  }

  return issues;
}

function validateDependencies(core: WorkspaceCore): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const entries = activeEntries(core);
  const byReference = new Map<string, ChangeEntry[]>();
  entries.forEach((entry) => {
    const key = normalizeRef(entry.reference);
    if (!key) return;
    const group = byReference.get(key) ?? [];
    group.push(entry);
    byReference.set(key, group);
  });

  for (const entry of entries) {
    if (entry.dependsOn.length === 0) continue;
    const missing: string[] = [];
    const moved: string[] = [];

    for (const dependency of entry.dependsOn) {
      const key = normalizeRef(dependency);
      const candidates = byReference.get(key) ?? [];
      if (candidates.length === 0) {
        missing.push(`#${key}`);
        continue;
      }
      const sameVersion = candidates.some(
        (candidate) => candidate.versionId === entry.versionId,
      );
      if (!sameVersion) {
        const candidateVersion = candidates[0]?.versionId ?? null;
        moved.push(
          `#${key} 已在 ${versionLabel(core, candidateVersion)}`,
        );
      }
    }

    if (missing.length > 0) {
      issues.push(
        issue(
          `dependency-missing-${entry.id}`,
          "blocker",
          "DEPENDENCY_MISSING",
          "依赖条目不存在",
          `“${entry.title}”依赖 ${missing.join("、")}，但归并结果中找不到对应条目。`,
          {
            entryIds: [entry.id],
            snippetIds: [entry.snippetId],
            suggestion: "补充依赖条目，或移除该条目的依赖标注。",
          },
        ),
      );
    }

    if (moved.length > 0) {
      const dependencyEntries = entry.dependsOn.flatMap(
        (reference) => byReference.get(normalizeRef(reference)) ?? [],
      );
      issues.push(
        issue(
          `dependency-moved-${entry.id}`,
          "blocker",
          "DEPENDENCY_MOVED",
          "依赖闭包被拆散",
          `“${entry.title}”位于 ${versionLabel(core, entry.versionId)}，但${moved.join("；")}。`,
          {
            entryIds: [entry.id, ...dependencyEntries.map((item) => item.id)],
            versionIds: [
              ...new Set(
                dependencyEntries.map((item) => item.versionId ?? ""),
              ),
            ].filter(Boolean),
            snippetIds: [
              entry.snippetId,
              ...dependencyEntries.map((item) => item.snippetId),
            ],
            suggestion: "将依赖与条目归入同一版本，或撤销本次移动。",
          },
        ),
      );
    }
  }

  issues.push(...validateDependencyCycles(entries));
  return issues;
}

function validateDependencyCycles(entries: ChangeEntry[]): ValidationIssue[] {
  const byReference = new Map<string, ChangeEntry>();
  entries.forEach((entry) => {
    const key = normalizeRef(entry.reference);
    if (key && !byReference.has(key)) byReference.set(key, entry);
  });
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const issues: ValidationIssue[] = [];
  const reported = new Set<string>();

  const walk = (entry: ChangeEntry, path: ChangeEntry[]): void => {
    if (visiting.has(entry.id)) {
      const cycleStart = path.findIndex((item) => item.id === entry.id);
      const cycle = path.slice(Math.max(cycleStart, 0));
      const key = cycle
        .map((item) => normalizeRef(item.reference))
        .sort()
        .join("-");
      if (reported.has(key)) return;
      reported.add(key);
      issues.push(
        issue(
          `dependency-cycle-${key}`,
          "blocker",
          "DEPENDENCY_CYCLE",
          "依赖关系成环",
          `依赖链 ${cycle.map((item) => `#${normalizeRef(item.reference)}`).join(" → ")} 无法确定发布次序。`,
          {
            entryIds: cycle.map((item) => item.id),
            snippetIds: [...new Set(cycle.map((item) => item.snippetId))],
            suggestion: "移除循环依赖中的一条标注。",
          },
        ),
      );
      return;
    }
    if (visited.has(entry.id)) return;
    visiting.add(entry.id);
    path.push(entry);
    for (const dependency of entry.dependsOn) {
      const target = byReference.get(normalizeRef(dependency));
      if (target) walk(target, path);
    }
    path.pop();
    visiting.delete(entry.id);
    visited.add(entry.id);
  };

  entries.forEach((entry) => walk(entry, []));
  return issues;
}

function validateDuplicateTitles(core: WorkspaceCore): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const groups = new Map<string, ChangeEntry[]>();
  const allSnippets = new Map(
    core.snippets.map((snippet) => [snippet.id, snippet]),
  );

  for (const entry of activeEntries(core)) {
    const normalizedTitle = entry.title
      .toLowerCase()
      .replace(/[\s·・,，。.!！:：;；—–-]/g, "");
    if (!normalizedTitle) continue;
    const key = `${entry.versionId}::${normalizedTitle}`;
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }

  for (const [key, entries] of groups) {
    if (entries.length < 2) continue;
    const first = entries[0];
    const labels = [
      ...new Set(
        entries.map(
          (entry) =>
            allSnippets.get(entry.snippetId)?.team ?? "未知团队",
        ),
      ),
    ];
    issues.push(
      issue(
        `duplicate-title-${key}`,
        "warning",
        "DUPLICATE_TITLE",
        "重复标题",
        `“${first.title}”在 ${versionLabel(core, first.versionId)} 中出现 ${entries.length} 次（${labels.join("、")}）。`,
        {
          entryIds: entries.map((entry) => entry.id),
          versionIds: first.versionId ? [first.versionId] : [],
          snippetIds: [...new Set(entries.map((entry) => entry.snippetId))],
          suggestion: "确认是否为同一变更；只保留信息最完整的一条。",
        },
      ),
    );
  }

  return issues;
}

function validateParseNotes(core: WorkspaceCore): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  core.snippets.forEach((snippet) => {
    snippet.notes.forEach((note) => {
      if (note.code === "missing-reference") return;
      if (note.code === "unknown-version") {
        issues.push(
          issue(
            `unknown-version-${note.id}`,
            "warning",
            "VERSION_INVALID",
            "未匹配版本规则",
            note.message,
            {
              entryIds: note.entryIds,
              snippetIds: [snippet.id],
              suggestion: "在版本规则中加入该版本，或调整片段标题。",
            },
          ),
        );
        return;
      }
      issues.push(
        issue(
          `duplicate-heading-${note.id}`,
          note.severity,
          "DUPLICATE_HEADING",
          "Markdown 标题重复",
          `${snippet.fileName}：${note.message}`,
          {
            entryIds: note.entryIds,
            snippetIds: [snippet.id],
            suggestion: "合并同名分节，避免生成不可确定的发布结构。",
          },
        ),
      );
    });
  });
  return issues;
}

export function validateWorkspace(core: WorkspaceCore): ValidationIssue[] {
  const issues: ValidationIssue[] = [
    ...validateVersionRules(core),
    ...validateReferences(core),
    ...validateDependencies(core),
    ...validateDuplicateTitles(core),
    ...validateParseNotes(core),
  ];

  const entries = allEntries(core);
  entries.forEach((entry) => {
    if (!entry.excluded && !entry.versionId) {
      issues.push(
        issue(
          `unassigned-${entry.id}`,
          "blocker",
          "UNASSIGNED_ENTRY",
          "条目没有归属版本",
          `“${entry.title}”仍处于未归版本状态。`,
          {
            entryIds: [entry.id],
            snippetIds: [entry.snippetId],
            suggestion: "将条目的原始版本加入版本规则后重新导入。",
          },
        ),
      );
    }
    if (!entry.excluded && !entry.reference) {
      issues.push(
        issue(
          `missing-reference-${entry.id}`,
          "warning",
          "MISSING_REFERENCE",
          "缺少引用编号",
          `“${entry.title}”没有引用编号，无法参与冲突与依赖检查。`,
          {
            entryIds: [entry.id],
            snippetIds: [entry.snippetId],
            suggestion: "在 Markdown 条目末尾补充 (#编号)。",
          },
        ),
      );
    }
  });

  return issues.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "blocker" ? -1 : 1;
    return a.title.localeCompare(b.title, "zh-CN");
  });
}

export function countBySeverity(issues: ValidationIssue[]): {
  blockers: number;
  warnings: number;
} {
  return issues.reduce(
    (counts, item) => {
      if (item.severity === "blocker") counts.blockers += 1;
      else counts.warnings += 1;
      return counts;
    },
    { blockers: 0, warnings: 0 },
  );
}

export interface MovePlan {
  entry: ChangeEntry;
  movedEntries: ChangeEntry[];
  closureEntries: ChangeEntry[];
  leftBehindDependents: ChangeEntry[];
}

export function buildMovePlan(
  core: WorkspaceCore,
  entryId: string,
  targetVersionId: string,
): MovePlan | null {
  const entry = findEntry(core, entryId);
  if (!entry) return null;
  const entries = activeEntries(core);
  const byReference = new Map<string, ChangeEntry[]>();
  entries.forEach((item) => {
    const key = normalizeRef(item.reference);
    if (!key) return;
    const group = byReference.get(key) ?? [];
    group.push(item);
    byReference.set(key, group);
  });

  const closure: ChangeEntry[] = [];
  const visited = new Set<string>([entry.id]);
  const queue = entry.dependsOn.map((reference) => ({
    reference,
    source: entry,
  }));
  while (queue.length > 0) {
    const next = queue.shift();
    if (!next) break;
    const candidates =
      byReference.get(normalizeRef(next.reference)) ?? [];
    const candidate =
      candidates.find(
        (item) => item.versionId === next.source.versionId,
      ) ?? candidates[0];
    if (!candidate || visited.has(candidate.id)) continue;
    visited.add(candidate.id);
    closure.push(candidate);
    candidate.dependsOn.forEach((reference) =>
      queue.push({ reference, source: candidate }),
    );
  }

  const movedIds = new Set([entry.id, ...closure.map((item) => item.id)]);
  const leftBehindDependents = entries.filter(
    (item) =>
      !movedIds.has(item.id) &&
      item.versionId !== targetVersionId &&
      item.dependsOn.some((ref) => movedIds.has(
        byReference.get(normalizeRef(ref))?.[0]?.id ?? "",
      )),
  );

  return {
    entry,
    movedEntries: [entry, ...closure],
    closureEntries: closure,
    leftBehindDependents,
  };
}

export function reorderVersion(
  versions: VersionRule[],
  versionId: string,
  direction: -1 | 1,
): VersionRule[] {
  const next = structuredClone(versions);
  const index = next.findIndex((version) => version.id === versionId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= next.length) return next;
  const [item] = next.splice(index, 1);
  if (item) next.splice(target, 0, item);
  return next;
}

function numericReference(reference: string): number {
  const match = reference.match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

export function orderTypeEntries(entries: ChangeEntry[]): ChangeEntry[] {
  const byReference = new Map<string, ChangeEntry>();
  entries.forEach((entry) => {
    const key = normalizeRef(entry.reference);
    if (key && !byReference.has(key)) byReference.set(key, entry);
  });
  const visited = new Set<string>();
  const result: ChangeEntry[] = [];
  const visit = (entry: ChangeEntry): void => {
    if (visited.has(entry.id)) return;
    visited.add(entry.id);
    entry.dependsOn.forEach((reference) => {
      const dependency = byReference.get(normalizeRef(reference));
      if (dependency) visit(dependency);
    });
    result.push(entry);
  };
  [...entries]
    .sort((a, b) => numericReference(a.reference) - numericReference(b.reference))
    .forEach(visit);
  return result;
}

export function generateMarkdown(
  core: WorkspaceCore,
  generatedAt = new Date(),
): string {
  const lines: string[] = [
    "# Changelog",
    "",
    `> 由汇流生成于 ${new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(generatedAt)} · 仅包含已归位条目`,
    "",
  ];

  for (const version of core.versions) {
    const entries = activeEntries(core).filter(
      (entry) => entry.versionId === version.id,
    );
    if (entries.length === 0) continue;
    const dateSuffix = version.date ? ` - ${version.date}` : "";
    lines.push(`## [${version.label}]${dateSuffix}`, "");
    const groups = new Map<string, ChangeEntry[]>();
    entries.forEach((entry) => {
      const group = groups.get(entry.type) ?? [];
      group.push(entry);
      groups.set(entry.type, group);
    });
    const types = [...groups.keys()].sort((a, b) => {
      const left = TYPE_ORDER.indexOf(a);
      const right = TYPE_ORDER.indexOf(b);
      if (left === -1 && right === -1) return a.localeCompare(b);
      if (left === -1) return 1;
      if (right === -1) return -1;
      return left - right;
    });
    for (const type of types) {
      lines.push(`### ${type}`);
      for (const entry of orderTypeEntries(groups.get(type) ?? [])) {
        const reference = entry.reference
          ? ` (${entry.reference.startsWith("#") ? entry.reference : `#${entry.reference}`})`
          : "";
        lines.push(`- ${entry.title}${reference}`);
      }
      lines.push("");
    }
  }

  return `${lines.join("\n").trim()}\n`;
}

export interface DestinationAudit {
  total: number;
  active: number;
  excluded: number;
  unassigned: number;
  unique: boolean;
  outputReferences: number;
  duplicateOutputIds: string[];
}

export function auditDestinations(core: WorkspaceCore): DestinationAudit {
  const entries = allEntries(core);
  const seen = new Set<string>();
  const duplicateOutputIds: string[] = [];
  let active = 0;
  let excluded = 0;
  let unassigned = 0;

  for (const entry of entries) {
    if (entry.excluded) {
      excluded += 1;
      continue;
    }
    if (!entry.versionId) {
      unassigned += 1;
      continue;
    }
    active += 1;
    if (seen.has(entry.id)) duplicateOutputIds.push(entry.id);
    seen.add(entry.id);
  }

  return {
    total: entries.length,
    active,
    excluded,
    unassigned,
    unique: duplicateOutputIds.length === 0,
    outputReferences: seen.size,
    duplicateOutputIds,
  };
}

export function allReferences(core: WorkspaceCore): Map<string, ChangeEntry[]> {
  const map = new Map<string, ChangeEntry[]>();
  for (const entry of activeEntries(core)) {
    const key = normalizeRef(entry.reference);
    if (!key) continue;
    const group = map.get(key) ?? [];
    group.push(entry);
    map.set(key, group);
  }
  return map;
}

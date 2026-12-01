import type {
  AppDatabase,
  ReleaseIssue,
  ReleaseSet,
  ReleaseValidation,
  RuleConfig,
  RuleMode,
} from "../types.js";
import {
  buildVersionMap,
  hasCycle,
  isAncestorOrSelf,
  relate,
  type VersionMap,
} from "./ancestry.js";

function issue(
  mode: RuleMode,
  code: string,
  message: string,
  refId?: string,
): ReleaseIssue | null {
  if (mode === "off") {
    return null;
  }
  return { severity: mode, code, message, refId };
}

function push(
  list: ReleaseIssue[],
  found: ReleaseIssue | null,
): void {
  if (found) {
    list.push(found);
  }
}

/** 依赖是否被满足：集合中存在同文档、且为最低版本本身或其后代的版本。 */
function dependencySatisfied(
  requiredDocId: string,
  minVersionId: string,
  selected: readonly string[],
  versionMap: VersionMap,
): boolean {
  return selected.some((id) => {
    const version = versionMap.get(id);
    if (!version || version.docId !== requiredDocId) {
      return false;
    }
    return isAncestorOrSelf(minVersionId, id, versionMap);
  });
}

/** 计算单个发布集合的完整校验结果（纯函数）。 */
export function validateReleaseSet(
  set: ReleaseSet,
  db: AppDatabase,
): ReleaseValidation {
  const versionMap = buildVersionMap(db.versions);
  const attachmentMap = new Map(
    db.attachments.map((attachment) => [attachment.id, attachment]),
  );
  const rule =
    db.ruleConfigs.find((config) => config.id === set.ruleConfigId) ??
    null;
  const effectiveRule: RuleConfig = rule ?? {
    id: "missing",
    name: "缺失规则",
    ancestry: "error",
    missingDependency: "error",
    duplicateContent: "warning",
    danglingReference: "error",
    updatedAt: "",
  };

  const issues: ReleaseIssue[] = [];
  let hasDanglingVersion = false;

  // 1. 悬空引用：规则配置本身已被删除。
  if (!rule) {
    push(
      issues,
      issue(
        effectiveRule.danglingReference,
        "DANGLING_RULE",
        `规则配置 ${set.ruleConfigId} 已被删除，当前使用默认严格规则兜底。`,
        set.ruleConfigId,
      ),
    );
  }

  // 2. 悬空版本引用：删除版本后保留的 ID 无法解析。
  const selectedVersions = [];
  for (const ref of set.versionRefs) {
    const version = versionMap.get(ref.versionId);
    if (!version) {
      hasDanglingVersion = true;
      push(
        issues,
        issue(
          effectiveRule.danglingReference,
          "DANGLING_VERSION",
          `引用的版本 ${ref.versionId} 已被删除，集合处于失效状态，请选择替代版本。`,
          ref.versionId,
        ),
      );
      continue;
    }
    selectedVersions.push(version);
  }
  const selectedIds = selectedVersions.map((version) => version.id);

  // 3. 祖先环（防御性）。
  if (hasCycle(versionMap)) {
    push(
      issues,
      issue(
        effectiveRule.ancestry,
        "ANCESTRY_CYCLE",
        "版本祖先链中检测到环，请检查版本的父版本设置。",
      ),
    );
  }

  // 4. 同文档祖先关系：分叉与跳代。
  const byDoc = new Map<string, typeof selectedVersions>();
  for (const version of selectedVersions) {
    const group = byDoc.get(version.docId) ?? [];
    group.push(version);
    byDoc.set(version.docId, group);
  }
  for (const group of byDoc.values()) {
    // 4a. 两两关系：互不为祖先即分叉（不同分支）。
    const divergentPairs = new Set<string>();
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const relation = relate(group[i], group[j], versionMap);
        if (relation === "divergent") {
          divergentPairs.add(group[i].id);
          divergentPairs.add(group[j].id);
          push(
            issues,
            issue(
              effectiveRule.ancestry,
              "ANCESTRY_BRANCH",
              `${group[i].label} 与 ${group[j].label} 属于同一文档的不同分支，互不为祖先。`,
              group[i].docId,
            ),
          );
        }
      }
    }
    // 4b. 跳代：仅对处于同一祖先链上的版本检查中间版本是否被跳过。
    const lineageMembers = group.filter(
      (version) => !divergentPairs.has(version.id),
    );
    if (lineageMembers.length >= 2) {
      const deepest = lineageMembers.reduce((acc, current) =>
        isAncestorOrSelf(acc.id, current.id, versionMap) ? current : acc,
      );
      const selectedSet = new Set(lineageMembers.map((version) => version.id));
      let cursor: string | null = deepest.parentId;
      while (cursor !== null) {
        const node = versionMap.get(cursor);
        if (!node) {
          break;
        }
        if (selectedSet.has(cursor)) {
          break;
        }
        if (node.docId === deepest.docId) {
          push(
            issues,
            issue(
              effectiveRule.ancestry,
              "ANCESTRY_GAP",
              `选择 ${deepest.label} 时跳过了中间版本 ${node.label}。`,
              deepest.docId,
            ),
          );
          break;
        }
        cursor = node.parentId;
      }
    }
  }

  // 5. 缺失依赖：版本声明的依赖必须被集合中的存活版本满足。
  for (const version of selectedVersions) {
    for (const dependency of version.dependencies) {
      const minVersion = versionMap.get(dependency.minVersionId);
      if (!minVersion) {
        push(
          issues,
          issue(
            effectiveRule.missingDependency,
            "DEP_TARGET_MISSING",
            `${version.label} 依赖的版本 ${dependency.minVersionId} 已不存在。`,
            version.id,
          ),
        );
        continue;
      }
      const satisfied = dependencySatisfied(
        dependency.requiredDocId,
        dependency.minVersionId,
        selectedIds,
        versionMap,
      );
      if (!satisfied) {
        push(
          issues,
          issue(
            effectiveRule.missingDependency,
            "MISSING_DEPENDENCY",
            `${version.label} 缺少依赖：文档 ${dependency.requiredDocId} 的 ${minVersion.label}（或其后代版本）。`,
            version.id,
          ),
        );
      }
    }
  }

  // 6. 重复内容：版本内容指纹。
  const versionHashes = new Map<string, string[]>();
  for (const version of selectedVersions) {
    const ids = versionHashes.get(version.contentHash) ?? [];
    ids.push(version.id);
    versionHashes.set(version.contentHash, ids);
  }
  for (const [hash, ids] of versionHashes) {
    if (ids.length > 1) {
      push(
        issues,
        issue(
          effectiveRule.duplicateContent,
          "DUP_VERSION",
          `内容指纹 ${hash} 在 ${ids.length} 个版本中重复。`,
          hash,
        ),
      );
    }
  }

  // 7. 附件：悬空、集合内重复、与版本捆绑附件重复。
  const setAttachmentHashes = new Map<string, string[]>();
  const bundledHashes = new Set(
    selectedVersions.flatMap((version) =>
      version.attachmentIds
        .map((id) => attachmentMap.get(id)?.contentHash)
        .filter((hash): hash is string => Boolean(hash)),
    ),
  );
  for (const attachmentId of set.attachmentIds) {
    const attachment = attachmentMap.get(attachmentId);
    if (!attachment) {
      push(
        issues,
          issue(
            effectiveRule.danglingReference,
            "DANGLING_ATTACHMENT",
            `附件 ${attachmentId} 已被删除。`,
            attachmentId,
          ),
      );
      continue;
    }
    const ids = setAttachmentHashes.get(attachment.contentHash) ?? [];
    ids.push(attachment.id);
    setAttachmentHashes.set(attachment.contentHash, ids);
  }
  for (const [hash, ids] of setAttachmentHashes) {
    if (ids.length > 1) {
      push(
        issues,
        issue(
          effectiveRule.duplicateContent,
          "DUP_ATTACHMENT",
          `附件内容指纹 ${hash} 被 ${ids.length} 个附件重复引用。`,
          hash,
        ),
      );
    }
    if (bundledHashes.has(hash)) {
      push(
        issues,
        issue(
          effectiveRule.duplicateContent,
          "DUP_ATTACHMENT_BUNDLED",
          `附件指纹 ${hash} 已包含在所选版本的捆绑附件中，无需重复选择。`,
          hash,
        ),
      );
    }
  }

  const errorCount = issues.filter((item) => item.severity === "error").length;
  const warningCount = issues.length - errorCount;
  return {
    issues,
    errorCount,
    warningCount,
    hasDanglingVersion,
    publishable: errorCount === 0,
  };
}

/** 集合的对外状态：含悬空版本引用时强制失效，否则沿用已发布/草稿状态。 */
export function effectiveStatus(
  set: ReleaseSet,
  db: AppDatabase,
): "draft" | "published" | "invalid" {
  if (validateReleaseSet(set, db).hasDanglingVersion) {
    return "invalid";
  }
  return set.status;
}

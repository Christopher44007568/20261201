import type {
  AppState,
  ImportedFragment,
  SourceSnippet,
  ValidationIssue,
  VersionRule,
  VersionStatus,
  WorkspaceCore,
} from "./types";
import {
  activeEntries,
  allEntries,
  auditDestinations,
  buildMovePlan,
  countBySeverity,
  findEntry,
  reorderVersion,
  sortVersionsNewestFirst,
  validateWorkspace,
  versionLabel,
} from "./engine";
import { parseMarkdown } from "./parser";
import { createSeedWorkspace } from "./seed";
import { clone, normalizeRef, nowTime, uid } from "./util";

const ACCENTS = ["#2f62e8", "#e86543", "#16846b", "#8b5bb5", "#b27618"];

export interface ToastMessage {
  kind: "success" | "error" | "info";
  title: string;
  detail?: string;
}

export interface PublishResult {
  ok: boolean;
  blockers: number;
  message: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  detail?: string;
}

export type Unsubscribe = () => void;

function createState(): AppState {
  const core = createSeedWorkspace();
  return {
    ...core,
    tab: "board",
    selectedEntryId: null,
    selectedSnippetId: null,
    teamFilter: null,
    search: "",
    dirtyChanges: 0,
    appliedAt: null,
    published: false,
    publishedAt: null,
    publishAttempted: false,
    issueFilter: "all",
  };
}

function parseStatus(value: string): VersionStatus {
  const normalized = value.trim().toLowerCase();
  if (["unreleased", "preview", "预发布", "未发布"].includes(normalized)) {
    return "unreleased";
  }
  if (["maintenance", "维护"].includes(normalized)) return "maintenance";
  if (["draft", "草稿"].includes(normalized)) return "draft";
  return "stable";
}

export function parseVersionRuleText(
  text: string,
  existing: VersionRule[],
): VersionRule[] {
  const idsByLabel = new Map(
    existing.map((version) => [version.label, version.id]),
  );
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const headingMatch = line.match(
        /^(?:\[)?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\])?(?:\s*[-–—|]\s*(\d{4}-\d{2}-\d{2}))?(?:\s*[-–—|]\s*(.+))?$/,
      );
      if (headingMatch) {
        return {
          id:
            idsByLabel.get(headingMatch[1] ?? "") ??
            uid("version"),
          label: headingMatch[1] ?? "",
          date: headingMatch[2] ?? "",
          status: parseStatus(headingMatch[3] ?? "stable"),
        };
      }
      const parts = line.split(/[|｜\t]/).map((part) => part.trim());
      return {
        id: idsByLabel.get(parts[0] ?? "") ?? uid("version"),
        label: (parts[0] ?? "").replace(/^v/, ""),
        date: parts[1] ?? "",
        status: parseStatus(parts[2] ?? "stable"),
      };
    });
}

export function versionRulesToText(versions: VersionRule[]): string {
  return versions
    .map((version) => {
      const status =
        version.status === "unreleased"
          ? "预发布"
          : version.status === "maintenance"
            ? "维护"
            : version.status === "draft"
              ? "草稿"
              : "稳定";
      return `${version.label} | ${version.date} | ${status}`;
    })
    .join("\n");
}

export function createStore() {
  const state = createState();
  let snapshot: WorkspaceCore | null = null;
  const listeners = new Set<() => void>();
  let toastHandler: ((toast: ToastMessage) => void) | null = null;

  const notify = (toast: ToastMessage): void => {
    toastHandler?.(toast);
  };

  const emit = (): void => {
    listeners.forEach((listener) => listener());
  };

  const addLog = (
    label: string,
    kind: WorkspaceCore["log"][number]["kind"],
  ): void => {
    state.log.unshift({
      id: uid("log"),
      time: nowTime(),
      label,
      kind,
    });
    state.log = state.log.slice(0, 30);
  };

  const beginSnapshot = (): void => {
    if (!snapshot || state.dirtyChanges === 0) {
      snapshot = {
        versions: clone(state.versions),
        snippets: clone(state.snippets),
        log: clone(state.log),
      };
    }
  };

  const markBatch = (label: string, count = 1): void => {
    beginSnapshot();
    state.dirtyChanges += count;
    state.published = false;
    state.publishedAt = null;
    state.publishAttempted = false;
    addLog(label, "move");
  };

  const assignEntryVersions = (): void => {
    const byLabel = new Map(
      state.versions.map((version) => [version.label, version.id]),
    );
    for (const snippet of state.snippets) {
      for (const entry of snippet.entries) {
        entry.versionId = byLabel.get(entry.sourceVersion) ?? null;
      }
    }
  };

  const insertVersion = (label: string, date: string): VersionRule => {
    const existing = state.versions.find(
      (version) => version.label === label,
    );
    if (existing) {
      if (!existing.date && date) existing.date = date;
      return existing;
    }
    const version: VersionRule = {
      id: uid("version"),
      label,
      date: date || "",
      status: date ? "draft" : "draft",
    };
    const insertion = state.versions.findIndex((candidate) => {
      const comparison = candidate.label.localeCompare(label, "en", {
        numeric: true,
      });
      return comparison < 0;
    });
    if (insertion === -1) state.versions.push(version);
    else state.versions.splice(insertion, 0, version);
    return version;
  };

  const addSnippet = (
    fragment: ImportedFragment,
    versionDateByLabel: Record<string, string>,
  ): SourceSnippet => {
    const snippetId = uid("snippet");
    const parsed = parseMarkdown(fragment.markdown, snippetId);
    const knownTeam = state.snippets.find(
      (snippet) => snippet.team === fragment.team,
    );
    const accent =
      fragment.accent ||
      knownTeam?.accent ||
      ACCENTS[state.snippets.length % ACCENTS.length] ||
      ACCENTS[0] ||
      "#2f62e8";

    for (const label of parsed.versionLabels) {
      insertVersion(label, parsed.versionDates[label] ?? versionDateByLabel[label] ?? "");
    }
    assignEntryVersions();

    const snippet: SourceSnippet = {
      id: snippetId,
      team: fragment.team,
      fileName: fragment.fileName,
      accent,
      markdown: fragment.markdown,
      originalMarkdown: fragment.markdown,
      importedAt: "刚刚",
      entries: parsed.entries,
      notes: parsed.notes,
    };
    state.snippets.push(snippet);
    return snippet;
  };

  const getIssues = (): ValidationIssue[] => validateWorkspace(state);

  const commonMutation = (message: string, detail?: string): ActionResult => {
    state.selectedEntryId = null;
    emit();
    notify({ kind: "success", title: message, detail });
    return { ok: true, message, detail };
  };

  const store = {
    getState(): AppState {
      return state;
    },

    getCore(): WorkspaceCore {
      return {
        versions: state.versions,
        snippets: state.snippets,
        log: state.log,
      };
    },

    getIssues,

    getCounts(): { blockers: number; warnings: number } {
      return countBySeverity(getIssues());
    },

    canUndo(): boolean {
      return snapshot !== null;
    },

    subscribe(listener: () => void): Unsubscribe {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    onToast(handler: (toast: ToastMessage) => void): void {
      toastHandler = handler;
    },

    setTab(tab: AppState["tab"]): void {
      state.tab = tab;
      emit();
    },

    setTeamFilter(team: string | null): void {
      state.teamFilter = team;
      emit();
    },

    setSearch(search: string): void {
      state.search = search;
      emit();
    },

    setIssueFilter(filter: AppState["issueFilter"]): void {
      state.issueFilter = filter;
      emit();
    },

    selectEntry(entryId: string | null): void {
      state.selectedEntryId = entryId;
      emit();
    },

    selectSnippet(snippetId: string | null): void {
      state.selectedSnippetId = snippetId;
      emit();
    },

    importFragments(fragments: ImportedFragment[]): ActionResult {
      if (fragments.length === 0) {
        return { ok: false, message: "没有可导入的 Markdown 片段" };
      }
      beginSnapshot();
      let entryCount = 0;
      let versionCount = 0;
      const beforeVersions = new Set(state.versions.map((version) => version.id));
      for (const fragment of fragments) {
        const snippet = addSnippet(fragment, {});
        entryCount += snippet.entries.length;
      }
      assignEntryVersions();
      for (const version of state.versions) {
        if (!beforeVersions.has(version.id)) versionCount += 1;
      }
      state.dirtyChanges += entryCount;
      state.tab = "board";
      state.teamFilter = null;
      state.published = false;
      addLog(
        `导入 ${fragments.length} 个片段 · ${entryCount} 条变更`,
        "import",
      );
      return commonMutation(
        `已导入 ${fragments.length} 个片段`,
        `${entryCount} 条变更进入当前批次${versionCount ? `，自动补充 ${versionCount} 个版本` : ""}`,
      );
    },

    replaceVersionRules(text: string): ActionResult {
      const parsed = parseVersionRuleText(text, state.versions);
      if (parsed.length === 0) {
        return { ok: false, message: "版本规则不能为空" };
      }
      beginSnapshot();
      state.versions = parsed;
      assignEntryVersions();
      state.dirtyChanges += parsed.length;
      state.published = false;
      addLog(`更新版本规则 · ${parsed.length} 个版本`, "rule");
      return commonMutation(
        "版本规则已写入当前批次",
        "尚未提交；应用时会再次校验顺序与日期",
      );
    },

    reorderVersion(versionId: string, direction: -1 | 1): ActionResult {
      const before = state.versions.map((version) => version.id).join(",");
      const next = reorderVersion(state.versions, versionId, direction);
      if (next.map((version) => version.id).join(",") === before) {
        return { ok: false, message: "版本已经位于边界" };
      }
      markBatch("调整版本顺序", 1);
      state.versions = next;
      return commonMutation(
        "版本顺序已调整",
        "若与版本号或发布日期冲突，应用将被阻止",
      );
    },

    sortVersions(): ActionResult {
      markBatch("按版本号重排规则", 1);
      state.versions = sortVersionsNewestFirst(state.versions);
      return commonMutation(
        "已按版本号从新到旧重排",
        "当前批次尚未应用",
      );
    },

    moveEntry(entryId: string, targetVersionId: string): ActionResult {
      const plan = buildMovePlan(state, entryId, targetVersionId);
      const entry = findEntry(state, entryId);
      if (!plan || !entry) {
        return { ok: false, message: "找不到要移动的条目" };
      }
      const target = state.versions.find(
        (version) => version.id === targetVersionId,
      );
      if (!target) return { ok: false, message: "目标版本不存在" };
      if (entry.versionId === targetVersionId && !entry.excluded) {
        return { ok: false, message: `条目已经位于 ${target.label}` };
      }

      markBatch(
        `移动 ${entry.reference || entry.title} → ${target.label}`,
        plan.movedEntries.length,
      );
      plan.movedEntries.forEach((item) => {
        item.versionId = targetVersionId;
        item.excluded = false;
        item.exclusionReason = "";
      });
      state.selectedEntryId = entryId;
      const afterIssues = getIssues();
      const affected = afterIssues.filter(
        (issue) =>
          issue.code === "DEPENDENCY_MOVED" &&
          issue.entryIds.includes(entryId),
      ).length;
      const detail =
        plan.closureEntries.length > 0
          ? `依赖闭包已校验 · 同步移动 ${plan.closureEntries.length} 条前置变更`
          : "依赖闭包已校验 · 无前置依赖";
      if (affected > 0) {
        notify({
          kind: "error",
          title: "移动已记录，但依赖闭包被拆散",
          detail: "应用与发布已被阻止，请在校验中心对齐版本或撤销整批。",
        });
        emit();
        return {
          ok: false,
          message: "依赖闭包被拆散",
          detail: "应用与发布已被阻止",
        };
      }
      if (plan.leftBehindDependents.length > 0) {
        notify({
          kind: "info",
          title: "检测到下游依赖",
          detail: `${plan.leftBehindDependents.length} 条变更仍依赖此次移动的条目，请在应用前复核。`,
        });
      }
      emit();
      notify({
        kind: "success",
        title: `已移至 ${target.label}`,
        detail,
      });
      return { ok: true, message: `已移至 ${target.label}`, detail };
    },

    resolveReference(entryId: string): ActionResult {
      const winner = findEntry(state, entryId);
      if (!winner) return { ok: false, message: "条目不存在" };
      const key = normalizeRef(winner.reference);
      const duplicates = activeEntries(state).filter(
        (entry) =>
          entry.id !== winner.id &&
          normalizeRef(entry.reference) === key,
      );
      if (duplicates.length === 0) {
        return { ok: false, message: "该引用没有其他冲突条目" };
      }
      markBatch(
        `保留 ${winner.reference} · ${versionLabel(state, winner.versionId)}`,
        duplicates.length,
      );
      duplicates.forEach((entry) => {
        entry.excluded = true;
        entry.exclusionReason = `与 ${versionLabel(state, winner.versionId)} 的保留条目冲突`;
      });
      state.selectedEntryId = winner.id;
      return commonMutation(
        "引用冲突已消解",
        `${duplicates.length} 条重复来源已标记为排除，仍保留在审计记录中`,
      );
    },

    excludeDuplicates(issue: ValidationIssue): ActionResult {
      const entries = issue.entryIds
        .map((entryId) => findEntry(state, entryId))
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
      if (entries.length < 2) {
        return { ok: false, message: "没有可去重的条目" };
      }
      const keeper = entries[0];
      if (!keeper) return { ok: false, message: "没有可保留的条目" };
      markBatch(`去重标题 · ${keeper.title}`, entries.length - 1);
      entries.slice(1).forEach((entry) => {
        entry.excluded = true;
        entry.exclusionReason = `重复标题，保留 ${keeper.reference || keeper.title}`;
      });
      return commonMutation(
        "重复标题已处理",
        `保留 ${keeper.reference || "首条"}，其余已显式排除`,
      );
    },

    alignDependency(issue: ValidationIssue): ActionResult {
      const dependent = issue.entryIds
        .map((entryId) => findEntry(state, entryId))
        .find((entry) => entry && issue.entryIds[0] === entry.id);
      const dependency = issue.entryIds
        .slice(1)
        .map((entryId) => findEntry(state, entryId))
        .find((entry) => entry && entry.versionId);
      if (!dependent || !dependency || !dependency.versionId) {
        return { ok: false, message: "无法确定依赖的目标版本" };
      }
      return store.moveEntry(dependent.id, dependency.versionId);
    },

    applyBatch(): ActionResult {
      const issues = getIssues();
      const counts = countBySeverity(issues);
      if (counts.blockers > 0) {
        state.publishAttempted = true;
        notify({
          kind: "error",
          title: `应用被 ${counts.blockers} 项阻塞`,
          detail: "事务未写入。请先处理同一引用跨版本、依赖拆散或版本顺序问题。",
        });
        emit();
        return {
          ok: false,
          message: "存在阻塞问题，未应用批次",
          detail: "所有编辑保持未提交状态",
        };
      }
      if (state.dirtyChanges === 0) {
        notify({
          kind: "info",
          title: "没有待应用的编辑",
          detail: "当前工作区已经是最近一次提交的状态。",
        });
        return { ok: false, message: "没有待应用的编辑" };
      }
      const audit = auditDestinations(state);
      if (!audit.unique || audit.unassigned > 0) {
        notify({
          kind: "error",
          title: "条目去向不唯一",
          detail: "事务已回滚，请检查未归位或重复输出的条目。",
        });
        return { ok: false, message: "条目去向检查未通过" };
      }
      const count = state.dirtyChanges;
      state.dirtyChanges = 0;
      state.appliedAt = new Date().toISOString();
      state.publishAttempted = false;
      addLog(`原子应用 ${count} 项编辑`, "apply");
      emit();
      notify({
        kind: "success",
        title: "批次已原子应用",
        detail: `${count} 项编辑一次提交，${audit.active} 条变更去向唯一`,
      });
      return {
        ok: true,
        message: "批次已原子应用",
        detail: `${count} 项编辑一次提交`,
      };
    },

    publish(): PublishResult {
      const issues = getIssues();
      const counts = countBySeverity(issues);
      if (counts.blockers > 0) {
        state.publishAttempted = true;
        addLog(`发布受阻 · ${counts.blockers} 个阻塞项`, "system");
        emit();
        notify({
          kind: "error",
          title: "发布已阻止",
          detail: `${counts.blockers} 个阻塞项未解决；同一引用不能出现在不同版本。`,
        });
        return {
          ok: false,
          blockers: counts.blockers,
          message: `发布被 ${counts.blockers} 个阻塞项阻止`,
        };
      }
      const audit = auditDestinations(state);
      if (!audit.unique || audit.unassigned > 0) {
        notify({
          kind: "error",
          title: "发布已阻止",
          detail: "每个原始条目必须拥有且只能拥有一个去向。",
        });
        return {
          ok: false,
          blockers: 1,
          message: "条目去向审计未通过",
        };
      }
      if (state.dirtyChanges > 0) {
        const applied = store.applyBatch();
        if (!applied.ok) {
          return { ok: false, blockers: 1, message: applied.message };
        }
      }
      state.published = true;
      state.publishedAt = new Date().toISOString();
      state.tab = "preview";
      addLog("发布变更日志", "publish");
      emit();
      notify({
        kind: "success",
        title: "变更日志已发布",
        detail: `${audit.active} 条变更已写入发布预览，仅保存在当前浏览器。`,
      });
      return { ok: true, blockers: 0, message: "发布成功" };
    },

    undoBatch(): ActionResult {
      if (!snapshot) {
        return { ok: false, message: "没有可撤销的批次" };
      }
      const restoredEntries = allEntries(snapshot).length;
      const restoredSnippets = snapshot.snippets.length;
      const restoredVersions = snapshot.versions.map(
        (version) => version.label,
      );
      state.versions = clone(snapshot.versions);
      state.snippets = clone(snapshot.snippets);
      state.log = clone(snapshot.log);
      state.dirtyChanges = 0;
      state.published = false;
      state.publishedAt = null;
      state.publishAttempted = false;
      state.selectedEntryId = null;
      state.teamFilter = null;
      state.search = "";
      state.tab = "board";
      snapshot = null;
      addLog(
        `撤销整批 · 恢复 ${restoredSnippets} 个片段与版本顺序`,
        "undo",
      );
      emit();
      notify({
        kind: "success",
        title: "整批操作已撤销",
        detail: `${restoredSnippets} 个原始片段、${restoredEntries} 条变更和版本顺序已完全恢复。`,
      });
      return {
        ok: true,
        message: "整批操作已撤销",
        detail: restoredVersions.join(" → "),
      };
    },

    resetDemo(): void {
      const core = createSeedWorkspace();
      state.versions = core.versions;
      state.snippets = core.snippets;
      state.log = core.log;
      state.dirtyChanges = 0;
      state.published = false;
      state.publishedAt = null;
      state.publishAttempted = false;
      state.selectedEntryId = null;
      state.teamFilter = null;
      state.search = "";
      state.tab = "board";
      snapshot = null;
      emit();
      notify({
        kind: "info",
        title: "示例工作区已重置",
        detail: "初始冲突与版本规则已恢复。",
      });
    },
  };

  return store;
}

export type Store = ReturnType<typeof createStore>;

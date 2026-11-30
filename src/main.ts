import "./styles.css";
import { generateMarkdown } from "./engine";
import {
  closeModal,
  copyText,
  downloadMarkdown,
  openImportModal,
  openRulesModal,
  showToast,
} from "./modals";
import { createStore } from "./store";
import { renderApplication } from "./view";

const appElement = document.querySelector<HTMLElement>("#app");
if (!appElement) throw new Error("Missing #app root");
const root: HTMLElement = appElement;

const store = createStore();
store.onToast(showToast);
let draggedEntryId: string | null = null;

function restoreState(): void {
  const focused = document.activeElement;
  const focusKey =
    focused instanceof HTMLElement ? focused.dataset.focusKey : undefined;
  const selectionStart =
    focused instanceof HTMLInputElement && focused.type !== "search"
      ? focused.selectionStart
      : null;
  const scrollPositions = new Map<string, number>();
  document.querySelectorAll<HTMLElement>("[data-scroll-key]").forEach((node) => {
    const key = node.dataset.scrollKey;
    if (key) scrollPositions.set(key, node.scrollTop);
  });

  root.innerHTML = renderApplication(store);

  document.querySelectorAll<HTMLElement>("[data-scroll-key]").forEach((node) => {
    const key = node.dataset.scrollKey;
    if (key && scrollPositions.has(key)) {
      node.scrollTop = scrollPositions.get(key) ?? 0;
    }
  });

  if (focusKey) {
    const target = document.querySelector<HTMLInputElement>(
      `[data-focus-key="${CSS.escape(focusKey)}"]`,
    );
    target?.focus();
    if (
      target &&
      selectionStart !== null &&
      target.type !== "search" &&
      target.setSelectionRange
    ) {
      const position = Math.min(selectionStart, target.value.length);
      target.setSelectionRange(position, position);
    }
  }
}

store.subscribe(restoreState);
restoreState();

function issueById(issueId: string) {
  return store.getIssues().find((issue) => issue.id === issueId);
}

function focusEntry(entryId: string): void {
  if (!entryId) return;
  const state = store.getState();
  const entry = state.snippets
    .flatMap((snippet) => snippet.entries)
    .find((item) => item.id === entryId);
  if (!entry) return;
  if (state.tab !== "board") store.setTab("board");
  store.selectEntry(entryId);
  requestAnimationFrame(() => {
    const card = document.querySelector<HTMLElement>(
      `[data-entry-id="${CSS.escape(entryId)}"]`,
    );
    if (!card) return;
    const details = card.closest("details");
    if (details) details.open = true;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("is-pulsed");
    window.setTimeout(() => card.classList.remove("is-pulsed"), 1200);
  });
}

document.addEventListener("click", (event) => {
  const target = event.target as Element;
  const actionElement = target.closest<HTMLElement>("[data-action]");
  if (!actionElement) return;
  const action = actionElement.dataset.action;
  if (!action) return;
  event.preventDefault();

  if (action === "open-import") {
    openImportModal(store);
    return;
  }
  if (action === "open-rules") {
    openRulesModal(store);
    return;
  }
  if (action === "undo") {
    store.undoBatch();
    return;
  }
  if (action === "apply") {
    store.applyBatch();
    return;
  }
  if (action === "publish") {
    store.publish();
    return;
  }
  if (action === "set-tab") {
    const tab = actionElement.dataset.tab;
    if (tab === "board" || tab === "sources" || tab === "preview") {
      store.setTab(tab);
    }
    return;
  }
  if (action === "filter-team") {
    const team = actionElement.dataset.team ?? null;
    const activeTeam = store.getState().teamFilter;
    store.setTeamFilter(activeTeam === team ? null : team);
    if (store.getState().tab !== "board") store.setTab("board");
    return;
  }
  if (action === "clear-team") {
    store.setTeamFilter(null);
    return;
  }
  if (action === "clear-search") {
    store.setSearch("");
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>("[data-role=search]")?.focus(),
    );
    return;
  }
  if (action === "version-up" || action === "version-down") {
    const versionId = actionElement.dataset.version;
    if (versionId) {
      store.reorderVersion(versionId, action === "version-up" ? -1 : 1);
    }
    return;
  }
  if (action === "sort-versions") {
    store.sortVersions();
    return;
  }
  if (action === "move-entry") {
    const entryId = actionElement.dataset.entry;
    const versionId = actionElement.dataset.version;
    actionElement.closest("details")?.removeAttribute("open");
    if (entryId && versionId) store.moveEntry(entryId, versionId);
    return;
  }
  if (action === "resolve-reference") {
    const entryId = actionElement.dataset.entry;
    if (entryId) store.resolveReference(entryId);
    return;
  }
  if (action === "dedupe") {
    const issue = issueById(actionElement.dataset.issue ?? "");
    if (issue) store.excludeDuplicates(issue);
    return;
  }
  if (action === "align-dependency") {
    const issue = issueById(actionElement.dataset.issue ?? "");
    if (issue) store.alignDependency(issue);
    return;
  }
  if (action === "focus-entry") {
    focusEntry(actionElement.dataset.entry ?? "");
    return;
  }
  if (action === "issue-filter") {
    const filter = actionElement.dataset.filter;
    if (filter === "all" || filter === "blocker" || filter === "warning") {
      store.setIssueFilter(filter);
    }
    return;
  }
  if (action === "copy-snippet") {
    const snippetId = actionElement.dataset.snippet;
    const snippet = store
      .getState()
      .snippets.find((item) => item.id === snippetId);
    if (snippet) {
      void copyText(snippet.originalMarkdown).then((copied) => {
        showToast({
          kind: copied ? "success" : "error",
          title: copied ? "原文已复制" : "复制失败",
          detail: copied ? snippet.fileName : "浏览器未授予剪贴板权限。",
        });
      });
    }
    return;
  }
  if (action === "copy-markdown") {
    const markdown = generateMarkdown(store.getState());
    void copyText(markdown).then((copied) => {
      showToast({
        kind: copied ? "success" : "error",
        title: copied ? "发布预览已复制" : "复制失败",
        detail: copied ? "Markdown 已写入剪贴板。" : "浏览器未授予剪贴板权限。",
      });
    });
    return;
  }
  if (action === "download-markdown") {
    downloadMarkdown(generateMarkdown(store.getState()));
    showToast({
      kind: "success",
      title: "已导出 CHANGELOG.md",
      detail: "文件仅在本地生成。",
    });
    return;
  }
  if (action === "reset-demo") {
    store.resetDemo();
  }
});

document.addEventListener("input", (event) => {
  const target = event.target as HTMLElement;
  if (target.matches("[data-role=search]")) {
    store.setSearch((target as HTMLInputElement).value);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (document.querySelector(".modal-backdrop")) {
      closeModal();
      return;
    }
    document
      .querySelectorAll<HTMLDetailsElement>("details[open]")
      .forEach((details) => {
        details.open = false;
      });
    return;
  }
  const target = event.target as HTMLElement;
  const typing =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !typing) {
    event.preventDefault();
    store.undoBatch();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    store.applyBatch();
  }
});

document.addEventListener("dragstart", (event) => {
  const target = event.target as Element;
  const card = target.closest<HTMLElement>(".entry-card[draggable=true]");
  if (!card) return;
  draggedEntryId = card.dataset.entryId ?? null;
  card.classList.add("is-dragging");
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedEntryId ?? "");
  }
});

document.addEventListener("dragend", (event) => {
  const target = event.target as Element;
  target.closest(".entry-card")?.classList.remove("is-dragging");
  document
    .querySelectorAll(".version-lane.is-drop-target")
    .forEach((lane) => lane.classList.remove("is-drop-target"));
  draggedEntryId = null;
});

document.addEventListener("dragover", (event) => {
  const lane = (event.target as Element).closest<HTMLElement>(
    "[data-drop-version]",
  );
  if (!lane || !draggedEntryId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  lane.classList.add("is-drop-target");
});

document.addEventListener("dragleave", (event) => {
  const lane = (event.target as Element).closest<HTMLElement>(
    "[data-drop-version]",
  );
  if (!lane) return;
  const related = event.relatedTarget as Node | null;
  if (!related || !lane.contains(related)) lane.classList.remove("is-drop-target");
});

document.addEventListener("drop", (event) => {
  const lane = (event.target as Element).closest<HTMLElement>(
    "[data-drop-version]",
  );
  if (!lane) return;
  event.preventDefault();
  lane.classList.remove("is-drop-target");
  const entryId =
    draggedEntryId || event.dataTransfer?.getData("text/plain") || "";
  const versionId = lane.dataset.dropVersion;
  draggedEntryId = null;
  if (entryId && versionId) store.moveEntry(entryId, versionId);
});

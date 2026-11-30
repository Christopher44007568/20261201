import "./styles.css";
import {
  asrSourceText,
  finalSourceText,
  projectToJson,
  projectToMarkdown,
  projectToPlainText,
  revisionsToMarkdown,
  speakerSourceText
} from "./exporters";
import { icon } from "./icons";
import {
  addSpeaker,
  mergeParagraphWithNext,
  rebindSpeaker,
  restoreRevision,
  splitParagraph,
  toggleParagraphProofread,
  updateSentenceText
} from "./project";
import {
  loadState,
  importProjectBackup,
  realignWithSources,
  resetWorkspace,
  saveState,
  storageAvailable,
  type AppState
} from "./store";
import type { ViewName } from "./types";
import { downloadFile } from "./utils";
import { viewLabels } from "./ui/base";
import { type ModalState } from "./ui/modals";
import { renderApplication } from "./ui/render";

const rootElement = document.querySelector<HTMLDivElement>("#app");
const toastElement = document.querySelector<HTMLDivElement>("#toast-root");
if (!rootElement || !toastElement) throw new Error("应用挂载点不存在");
const appRoot: HTMLDivElement = rootElement;
const toastRoot: HTMLDivElement = toastElement;

let state: AppState = loadState();
let modal: ModalState | null = null;
let toastTimer = 0;

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, "_");
}

function rememberFocus(): { selector: string; start: number | null; end: number | null } | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return null;
  if (!appRoot?.contains(active)) return null;
  const selector = active.id
    ? `#${CSS.escape(active.id)}`
    : active.getAttribute("data-filter")
      ? `[data-filter="${active.getAttribute("data-filter")}"]`
      : null;
  if (!selector) return null;
  return {
    selector,
    start: typeof active.selectionStart === "number" ? active.selectionStart : null,
    end: typeof active.selectionEnd === "number" ? active.selectionEnd : null
  };
}

function restoreFocus(memory: ReturnType<typeof rememberFocus>): void {
  if (!memory) return;
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(memory.selector);
    if (!target) return;
    target.focus({ preventScroll: true });
    if (memory.start !== null && memory.end !== null) {
      try {
        target.setSelectionRange(memory.start, memory.end);
      } catch {
        // Select elements do not expose text selection.
      }
    }
  });
}

function render(): void {
  const focus = rememberFocus();
  appRoot.innerHTML = renderApplication(state, modal);
  document.title = `${viewLabels[state.view]} · 声迹`;
  restoreFocus(focus);
  if (modal) {
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        ".modal input:not([type=radio]), .modal textarea, .modal select, .modal-close"
      );
      target?.focus({ preventScroll: true });
    });
  }
}

function markSaved(): void {
  const savedAt = saveState(state);
  const element = document.querySelector<HTMLElement>(".save-state");
  if (element) {
    const time = new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date(savedAt));
    element.innerHTML = `<i></i>已保存 ${time}`;
  }
}

function toast(message: string, tone: "success" | "warning" | "info" = "success"): void {
  window.clearTimeout(toastTimer);
  toastRoot.innerHTML = `
    <div class="toast toast-${tone}">
      <span class="toast-icon">${icon(tone === "success" ? "checkCircle" : tone === "warning" ? "info" : "spark")}</span>
      <span>${message}</span>
    </div>
  `;
  requestAnimationFrame(() => toastRoot.querySelector(".toast")?.classList.add("is-visible"));
  toastTimer = window.setTimeout(() => {
    toastRoot.querySelector(".toast")?.classList.remove("is-visible");
    window.setTimeout(() => {
      toastRoot.innerHTML = "";
    }, 220);
  }, 3400);
}

function openModal(next: ModalState): void {
  modal = next;
  render();
}

function closeModal(): void {
  modal = null;
  render();
}

function setView(view: ViewName): void {
  state.view = view;
  state.splitModeId = null;
  modal = null;
  markSaved();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function downloadForFormat(format: string): void {
  const base = safeFilename(state.project.title);
  if (format === "markdown") {
    downloadFile(`${base}_校订稿.md`, projectToMarkdown(state.project), "text/markdown;charset=utf-8");
    toast("Markdown 校订稿已导出");
  } else if (format === "text") {
    downloadFile(`${base}_转录稿.txt`, projectToPlainText(state.project), "text/plain;charset=utf-8");
    toast("纯文本转录稿已导出");
  } else if (format === "json") {
    downloadFile(`${base}_项目备份.json`, projectToJson(state.project), "application/json;charset=utf-8");
    toast("完整项目备份已导出");
  }
  closeModal();
}

function downloadSource(source: string): void {
  if (source === "asr") {
    downloadFile(
      safeFilename(state.project.sources.asrFile || "自动转录") + ".txt",
      asrSourceText(state.project),
      "text/plain;charset=utf-8"
    );
  } else if (source === "final") {
    downloadFile(
      safeFilename(state.project.sources.finalFile || "最终校对版") + ".txt",
      finalSourceText(state.project),
      "text/plain;charset=utf-8"
    );
  } else {
    downloadFile(
      safeFilename(state.project.sources.speakerFile || "说话人表") + ".csv",
      speakerSourceText(state.project),
      "text/csv;charset=utf-8"
    );
  }
  toast("来源文件已下载");
}

document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const viewTarget = target.closest<HTMLElement>("[data-view]");
  if (viewTarget?.dataset.view) {
    event.preventDefault();
    setView(viewTarget.dataset.view as ViewName);
    return;
  }

  const actionTarget = target.closest<HTMLElement>("[data-action]");
  if (!actionTarget) return;
  const action = actionTarget.dataset.action;
  if (!action) return;

  if (action === "close-modal") {
    if (actionTarget.classList.contains("modal-layer") && target.closest("[data-modal-panel]")) return;
    closeModal();
    return;
  }

  switch (action) {
    case "go-align":
      event.preventDefault();
      setView("align");
      break;
    case "open-import":
      openModal({ type: "import" });
      break;
    case "open-export":
      openModal({ type: "export" });
      break;
    case "open-add-speaker":
      openModal({ type: "add-speaker" });
      break;
    case "open-reset":
      openModal({ type: "reset" });
      break;
    case "open-project-menu":
    case "project-menu":
      openModal({ type: "project" });
      break;
    case "select-paragraph": {
      const paragraphId = actionTarget.dataset.paragraphId;
      if (paragraphId) {
        state.selectedParagraphId = paragraphId;
        render();
      }
      break;
    }
    case "toggle-split": {
      const paragraphId = actionTarget.dataset.paragraphId;
      if (!paragraphId) break;
      state.selectedParagraphId = paragraphId;
      state.splitModeId = state.splitModeId === paragraphId ? null : paragraphId;
      render();
      break;
    }
    case "split": {
      const paragraphId = actionTarget.dataset.paragraphId;
      const boundary = Number(actionTarget.dataset.boundary);
      if (!paragraphId || !Number.isFinite(boundary)) break;
      const created = splitParagraph(state.project, paragraphId, boundary);
      if (created) {
        state.selectedParagraphId = created.id;
        state.splitModeId = null;
        markSaved();
        render();
        toast("已建立新段落边界；句子只移动、不复制");
      } else {
        toast("无法在该位置拆分段落", "warning");
      }
      break;
    }
    case "merge": {
      const paragraphId = actionTarget.dataset.paragraphId;
      if (!paragraphId) break;
      const merged = mergeParagraphWithNext(state.project, paragraphId);
      if (merged) {
        state.selectedParagraphId = merged.id;
        state.splitModeId = null;
        markSaved();
        render();
        toast("相邻段落已合并，句子引用保持唯一");
      } else {
        toast("相邻段落说话人不同，请先统一说话人", "warning");
      }
      break;
    }
    case "toggle-proofread": {
      const paragraphId = actionTarget.dataset.paragraphId;
      if (!paragraphId) break;
      const paragraph = state.project.paragraphs.find((item) => item.id === paragraphId);
      const wasProofread = paragraph?.sentences.every((sentence) => sentence.proofread) ?? false;
      if (toggleParagraphProofread(state.project, paragraphId)) {
        markSaved();
        render();
        toast(wasProofread ? "已撤回该段校对标记" : "该段已标记为校对完成");
      }
      break;
    }
    case "edit-paragraph": {
      const paragraphId = actionTarget.dataset.paragraphId;
      if (paragraphId) openModal({ type: "edit-paragraph", paragraphId });
      break;
    }
    case "preview-source": {
      const source = actionTarget.dataset.source;
      openModal({
        type: "preview-source",
        source: source === "final" || source === "speakers" ? source : "asr"
      });
      break;
    }
    case "download-source":
      downloadSource(actionTarget.dataset.source ?? "asr");
      break;
    case "export-format":
      downloadForFormat(actionTarget.dataset.format ?? "markdown");
      break;
    case "export-project-backup":
      downloadFile(
        `${safeFilename(state.project.title)}_项目备份.json`,
        projectToJson(state.project),
        "application/json;charset=utf-8"
      );
      toast("完整项目备份已导出");
      closeModal();
      break;
    case "export-history":
      downloadFile(
        `${safeFilename(state.project.title)}_修订日志.md`,
        revisionsToMarkdown(state.project),
        "text/markdown;charset=utf-8"
      );
      toast("修订日志已导出");
      break;
    case "restore-revision": {
      const revisionId = actionTarget.dataset.revisionId;
      if (revisionId) openModal({ type: "restore", revisionId });
      break;
    }
    case "confirm-restore": {
      const revisionId = actionTarget.dataset.revisionId;
      if (revisionId && restoreRevision(state.project, revisionId)) {
        state.selectedParagraphId = state.project.paragraphs[0]?.id ?? null;
        state.splitModeId = null;
        modal = null;
        markSaved();
        render();
        toast("历史版本已恢复，恢复动作也已写入修订记录");
      }
      break;
    }
    case "confirm-reset":
      state = resetWorkspace();
      modal = null;
      markSaved();
      render();
      toast("工作区已重置为示例项目");
      break;
    case "filter-speaker": {
      const speakerId = actionTarget.dataset.speakerId;
      if (speakerId) {
        state.filters.speakerId = speakerId;
        state.filters.status = "all";
        state.filters.query = "";
        setView("align");
      }
      break;
    }
    case "clear-filters":
      state.filters = { query: "", speakerId: "all", status: "all" };
      render();
      break;
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.dataset.action === "rebind") {
    const paragraphId = target.dataset.paragraphId;
    if (!paragraphId) return;
    if (rebindSpeaker(state.project, paragraphId, target.value)) {
      state.selectedParagraphId = paragraphId;
      markSaved();
      render();
      toast("说话人已重新绑定，原有校对状态已保留");
    }
    return;
  }
  if (target.dataset.filter === "speaker") {
    state.filters.speakerId = target.value;
    render();
  }
});

document.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (target.dataset.filter === "query") {
    if ((event as InputEvent).isComposing) return;
    state.filters.query = target.value;
    render();
  }
});

document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const statusTarget = target.closest<HTMLElement>("[data-status-filter]");
  if (statusTarget?.dataset.statusFilter) {
    state.filters.status = statusTarget.dataset.statusFilter as AppState["filters"]["status"];
    render();
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.type !== "file") return;
  if (target.dataset.projectRestore !== undefined) {
    const file = target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      try {
        const result = importProjectBackup(state, String(reader.result ?? ""));
        modal = null;
        markSaved();
        render();
        toast(`项目备份已恢复：${result.paragraphs} 个段落与完整修订历史`);
      } catch (error) {
        toast(error instanceof Error ? error.message : "项目备份导入失败", "warning");
      }
    });
    reader.readAsText(file, "utf-8");
    return;
  }
  const source = target.dataset.fileFor;
  const file = target.files?.[0];
  if (!source || !file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    const textarea = document.querySelector<HTMLTextAreaElement>(`#import-${source}`);
    const filename = document.querySelector<HTMLElement>(`[data-filename-for="${source}"]`);
    if (textarea) textarea.value = String(reader.result ?? "");
    if (filename) filename.textContent = file.name;
    toast(`${file.name} 已读入，点击「开始合并」生效`, "info");
  });
  reader.readAsText(file, "utf-8");
});

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  const kind = form.dataset.form;
  if (!kind) return;
  event.preventDefault();

  if (kind === "import") {
    const data = new FormData(form);
    const asr = String(data.get("asr") ?? "");
    const final = String(data.get("final") ?? "");
    const speakers = String(data.get("speakers") ?? "");
    try {
      const result = realignWithSources(state, asr, final, speakers, {
        asr: document.querySelector<HTMLElement>('[data-filename-for="asr"]')?.textContent ?? "",
        final: document.querySelector<HTMLElement>('[data-filename-for="final"]')?.textContent ?? "",
        speakers:
          document.querySelector<HTMLElement>('[data-filename-for="speakers"]')?.textContent ?? ""
      });
      modal = null;
      state.view = "align";
      markSaved();
      render();
      toast(
        `合并完成：${result.paragraphs} 段，${result.matched} 句已建立来源映射${result.unmatched ? `，${result.unmatched} 条待确认` : ""}`
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "素材解析失败", "warning");
    }
    return;
  }

  if (kind === "edit-paragraph") {
    const paragraphId = form.dataset.paragraphId;
    if (!paragraphId) return;
    const data = new FormData(form);
    let changed = 0;
    data.forEach((value, key) => {
      if (!key.startsWith("sentence:")) return;
      const sentenceId = key.slice("sentence:".length);
      if (updateSentenceText(state.project, paragraphId, sentenceId, String(value))) changed += 1;
    });
    if (changed) {
      modal = null;
      state.selectedParagraphId = paragraphId;
      markSaved();
      render();
      toast(`已保存 ${changed} 处文本修订，相关句子转为待校对`);
    } else {
      closeModal();
      toast("文本没有变化", "info");
    }
    return;
  }

  if (kind === "add-speaker") {
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    if (!name) {
      toast("请填写说话人姓名", "warning");
      return;
    }
    addSpeaker(state.project, {
      name,
      role: String(data.get("role") ?? "待确认"),
      note: String(data.get("note") ?? "").trim(),
      color: String(data.get("color") ?? "#B45F3C"),
      initials: name.slice(0, 2)
    });
    modal = null;
    markSaved();
    render();
    toast(`${name} 已加入说话人表`);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (modal) closeModal();
    else if (state.splitModeId) {
      state.splitModeId = null;
      render();
    }
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    markSaved();
    toast("项目已保存到当前浏览器");
    return;
  }
  const target = event.target as HTMLElement;
  const isTyping =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement;
  if (event.key === "/" && !isTyping) {
    event.preventDefault();
    document.querySelector<HTMLInputElement>("#paragraph-search")?.focus();
  }
});

if (!state.selectedParagraphId) state.selectedParagraphId = state.project.paragraphs[0]?.id ?? null;
if (!storageAvailable()) {
  toast("浏览器本地存储不可用，本次修订将无法持久保存", "warning");
}
markSaved();
render();

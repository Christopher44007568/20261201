import {
  applyRenumberPreview,
  createReference,
  createRenumberPreview,
  numberTargets,
  removeReference,
  removeSection,
  removeTarget,
  validateDocument,
} from "./engine";
import { createInitialDocument } from "./data";
import type {
  RenumberPreview,
  StandardDocument,
  ValidationReport,
} from "./types";

const STORAGE_KEY = "crossref-studio-document-v1";

export type InspectorTab = "health" | "index" | "issues";

export interface PickerState {
  sourceSectionId: string;
  targetId: string;
}

export interface PublishState {
  report: ValidationReport;
  phase: "blocked" | "confirm" | "published";
}

export interface ToastState {
  id: number;
  message: string;
  tone: "success" | "warn" | "info";
  actionLabel?: string;
  action?: () => void;
}

export interface StudioState {
  doc: StandardDocument;
  selectedSectionId: string;
  selectedTargetId: string;
  inspectorTab: InspectorTab;
  preview: RenumberPreview | null;
  picker: PickerState | null;
  publish: PublishState | null;
  toast: ToastState | null;
  search: string;
  canUndo: boolean;
}

function loadDocument(): StandardDocument {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialDocument();
    const parsed = JSON.parse(raw) as StandardDocument;
    if (
      !parsed ||
      !Array.isArray(parsed.sections) ||
      !Array.isArray(parsed.targets) ||
      !Array.isArray(parsed.references)
    ) {
      return createInitialDocument();
    }
    return parsed;
  } catch {
    return createInitialDocument();
  }
}

export class StudioStore {
  private listeners = new Set<(state: StudioState) => void>();
  private undoStack: StandardDocument[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  state: StudioState;

  constructor() {
    const doc = loadDocument();
    this.state = {
      doc,
      selectedSectionId: doc.sections[0]?.id ?? "",
      selectedTargetId: "",
      inspectorTab: "health",
      preview: null,
      picker: null,
      publish: null,
      toast: null,
      search: "",
      canUndo: false,
    };
  }

  subscribe(listener: (state: StudioState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.state = { ...this.state, canUndo: this.undoStack.length > 0 };
    this.listeners.forEach((listener) => listener(this.state));
  }

  private save(): void {
    this.state.doc.lastSavedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state.doc));
    } catch {
      this.showToast("本地存储空间不足，当前修改仅在本次会话中保留", "warn");
    }
  }

  private commit(doc: StandardDocument): void {
    this.undoStack.push(structuredClone(this.state.doc));
    if (this.undoStack.length > 30) this.undoStack.shift();
    const nextDoc =
      doc.status === "published" ? { ...doc, status: "draft" as const } : doc;
    this.state = {
      ...this.state,
      doc: nextDoc,
      selectedSectionId:
        nextDoc.sections.find(
          (section) => section.id === this.state.selectedSectionId,
        )?.id ??
        nextDoc.sections[0]?.id ??
        "",
    };
    this.save();
    this.emit();
  }

  setSelectedSection(sectionId: string): void {
    this.state = { ...this.state, selectedSectionId: sectionId };
    this.emit();
  }

  setSelectedTarget(targetId: string): void {
    this.state = { ...this.state, selectedTargetId: targetId };
    this.emit();
  }

  setInspectorTab(tab: InspectorTab): void {
    this.state = { ...this.state, inspectorTab: tab };
    this.emit();
  }

  setSearch(search: string): void {
    this.state = { ...this.state, search };
    this.emit();
  }

  renameDocumentTitle(title: string): void {
    const nextTitle = title.trim();
    if (!nextTitle || nextTitle === this.state.doc.title) return;
    this.commit({ ...this.state.doc, title: nextTitle });
  }

  renameSection(sectionId: string, title: string): void {
    const nextTitle = title.trim();
    const section = this.state.doc.sections.find(
      (item) => item.id === sectionId,
    );
    if (!section || !nextTitle || nextTitle === section.title) return;
    this.commit({
      ...this.state.doc,
      sections: this.state.doc.sections.map((item) =>
        item.id === sectionId ? { ...item, title: nextTitle } : item,
      ),
    });
  }

  updateParagraphText(
    sectionId: string,
    paragraphId: string,
    text: string,
  ): void {
    const nextText = text.trim();
    if (!nextText) return;
    const section = this.state.doc.sections.find(
      (item) => item.id === sectionId,
    );
    const paragraph = section?.paragraphs.find(
      (item) => item.id === paragraphId,
    );
    if (
      !paragraph ||
      paragraph.parts.some((part) => part.type === "ref") ||
      (paragraph.parts.length === 1 &&
        paragraph.parts[0].type === "text" &&
        paragraph.parts[0].text.trim() === nextText)
    ) {
      return;
    }
    this.commit({
      ...this.state.doc,
      sections: this.state.doc.sections.map((item) =>
        item.id !== sectionId
          ? item
          : {
              ...item,
              paragraphs: item.paragraphs.map((current) =>
                current.id !== paragraphId
                  ? current
                  : { ...current, parts: [{ type: "text", text: nextText }] },
              ),
            },
      ),
    });
  }

  openPicker(sourceSectionId: string, targetId = ""): void {
    this.state = {
      ...this.state,
      picker: { sourceSectionId, targetId },
      publish: null,
    };
    this.emit();
  }

  closePicker(): void {
    this.state = { ...this.state, picker: null };
    this.emit();
  }

  choosePickerTarget(targetId: string): void {
    if (!this.state.picker) return;
    this.state = {
      ...this.state,
      picker: { ...this.state.picker, targetId },
    };
    this.emit();
  }

  confirmPicker(): void {
    const picker = this.state.picker;
    if (!picker?.targetId) return;
    const result = createReference(
      this.state.doc,
      picker.sourceSectionId,
      picker.targetId,
    );
    if (!result.refId) {
      this.showToast("无法创建引用，目标对象不存在", "warn");
      return;
    }
    this.state = {
      ...this.state,
      picker: null,
      selectedSectionId: picker.sourceSectionId,
      inspectorTab: "issues",
    };
    this.commit(result.doc);
    const report = validateDocument(this.state.doc);
    const cycle = report.issues.find(
      (issue) => issue.code === "reference-cycle",
    );
    this.showToast(
      cycle ? "已插入引用，同时检测到循环引用" : "交叉引用已插入",
      cycle ? "warn" : "success",
    );
  }

  openRenumberPreview(newOrder?: string[]): void {
    const order =
      newOrder ?? this.state.doc.sections.map((section) => section.id);
    const preview = createRenumberPreview(this.state.doc, order);
    this.state = {
      ...this.state,
      preview,
      picker: null,
      publish: null,
    };
    this.emit();
  }

  closeRenumberPreview(): void {
    this.state = { ...this.state, preview: null };
    this.emit();
  }

  togglePreviewReference(refId: string): void {
    if (!this.state.preview) return;
    this.state = {
      ...this.state,
      preview: {
        ...this.state.preview,
        referenceChanges: this.state.preview.referenceChanges.map((change) =>
          change.refId === refId
            ? { ...change, selected: !change.selected }
            : change,
        ),
      },
    };
    this.emit();
  }

  toggleAllPreviewReferences(selected: boolean): void {
    if (!this.state.preview) return;
    this.state = {
      ...this.state,
      preview: {
        ...this.state.preview,
        referenceChanges: this.state.preview.referenceChanges.map((change) => ({
          ...change,
          selected,
        })),
      },
    };
    this.emit();
  }

  applyPreview(): void {
    const preview = this.state.preview;
    if (!preview) return;
    const selected = new Set(
      preview.referenceChanges
        .filter((change) => change.selected)
        .map((change) => change.refId),
    );
    const next = applyRenumberPreview(this.state.doc, preview, selected);
    const skipped = preview.referenceChanges.length - selected.size;
    this.state = { ...this.state, preview: null, inspectorTab: "health" };
    this.commit(next);
    this.showToast(
      skipped
        ? `已重编号，跳过 ${skipped} 处引用；发布前需完成同步`
        : `编号与 ${selected.size} 处正文引用已同步`,
      skipped ? "warn" : "success",
    );
  }

  moveSection(sectionId: string, direction: -1 | 1): void {
    const order = this.state.doc.sections.map((section) => section.id);
    const index = order.indexOf(sectionId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= order.length) {
      this.showToast(
        direction < 0 ? "已经是第一章" : "已经是最后一章",
        "info",
      );
      return;
    }
    [order[index], order[nextIndex]] = [order[nextIndex], order[index]];
    this.openRenumberPreview(order);
  }

  dropSection(sourceId: string, targetId: string): void {
    if (sourceId === targetId) return;
    const order = this.state.doc.sections.map((section) => section.id);
    const from = order.indexOf(sourceId);
    const to = order.indexOf(targetId);
    if (from < 0 || to < 0) return;
    order.splice(from, 1);
    order.splice(to, 0, sourceId);
    this.openRenumberPreview(order);
  }

  addSection(afterId?: string): void {
    const id = `sec-new-${Date.now().toString(36)}`;
    const section = {
      id,
      title: "新建章节",
      paragraphs: [
        {
          id: `p-${Date.now().toString(36)}`,
          parts: [
            {
              type: "text" as const,
              text: "请输入本章节的技术要求。可使用章节操作中的“插入引用”建立交叉引用。",
            },
          ],
        },
      ],
    };
    const sections = [...this.state.doc.sections];
    const insertAt = afterId
      ? sections.findIndex((item) => item.id === afterId) + 1
      : sections.length;
    sections.splice(insertAt, 0, section);
    this.state = {
      ...this.state,
      selectedSectionId: id,
      inspectorTab: "health",
    };
    this.commit({ ...this.state.doc, sections });
    this.showToast("已在本文件末尾插入新章节", "success");
  }

  deleteSection(sectionId: string): void {
    const section = this.state.doc.sections.find(
      (item) => item.id === sectionId,
    );
    if (!section) return;
    const next = removeSection(this.state.doc, sectionId);
    this.commit(next);
    this.showToast(`已删除“${section.title}”，相关引用已标记`, "warn", {
      label: "撤销",
      action: () => this.undo(),
    });
    if (validateDocument(next).issues.length) {
      this.state = { ...this.state, inspectorTab: "issues" };
      this.emit();
    }
  }

  deleteTarget(targetId: string): void {
    const target = numberTargets(this.state.doc).get(targetId);
    if (!target) return;
    const next = removeTarget(this.state.doc, targetId);
    this.commit(next);
    this.showToast(`已删除“${target.title}”，受影响引用已标记`, "warn", {
      label: "撤销",
      action: () => this.undo(),
    });
    this.state = { ...this.state, inspectorTab: "issues" };
    this.emit();
  }

  deleteReference(refId: string): void {
    const next = removeReference(this.state.doc, refId);
    this.commit(next);
    this.showToast("引用已从正文移除", "success", {
      label: "撤销",
      action: () => this.undo(),
    });
  }

  openPublish(): void {
    const report = validateDocument(this.state.doc);
    this.state = {
      ...this.state,
      publish: {
        report,
        phase: !report.canPublish
          ? "blocked"
          : this.state.doc.status === "published"
            ? "published"
            : "confirm",
      },
      inspectorTab: report.issues.length ? "issues" : "health",
    };
    this.emit();
  }

  closePublish(): void {
    this.state = { ...this.state, publish: null };
    this.emit();
  }

  confirmPublish(): void {
    const report = validateDocument(this.state.doc);
    if (!report.canPublish) {
      this.state = {
        ...this.state,
        publish: { report, phase: "blocked" },
      };
      this.emit();
      return;
    }
    const next: StandardDocument = {
      ...this.state.doc,
      status: "published",
      lastSavedAt: new Date().toISOString(),
    };
    const previous = this.state.doc;
    this.state = {
      ...this.state,
      doc: next,
      publish: { report, phase: "published" },
    };
    this.undoStack.push(structuredClone(previous));
    this.save();
    this.emit();
  }

  locate(sectionId: string, refId?: string): void {
    this.state = {
      ...this.state,
      selectedSectionId: sectionId,
      publish: null,
      picker: null,
    };
    this.emit();
    requestAnimationFrame(() => {
      const selector = refId
        ? `[data-ref-id="${CSS.escape(refId)}"]`
        : `.document-section[data-section-id="${CSS.escape(sectionId)}"]`;
      document.querySelector(selector)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      if (refId) {
        document.querySelector(selector)?.classList.add("pulse-target");
        setTimeout(
          () => document.querySelector(selector)?.classList.remove("pulse-target"),
          1200,
        );
      }
    });
  }

  scrollToTarget(targetId: string): void {
    const target = numberTargets(this.state.doc).get(targetId);
    this.state = {
      ...this.state,
      selectedTargetId: targetId,
      selectedSectionId:
        target?.kind === "section"
          ? target.id
          : target?.sectionId ?? this.state.selectedSectionId,
    };
    this.emit();
    requestAnimationFrame(() => {
      const selector =
        target?.kind === "section"
          ? `.document-section[data-section-id="${CSS.escape(targetId)}"]`
          : `[data-target-id="${CSS.escape(targetId)}"]`;
      document
        .querySelector(selector)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  undo(): void {
    const previous = this.undoStack.pop();
    if (!previous) {
      this.showToast("没有可撤销的操作", "info");
      return;
    }
    this.state = {
      ...this.state,
      doc: previous,
      preview: null,
      picker: null,
      publish: null,
      inspectorTab: "health",
      selectedSectionId:
        previous.sections[0]?.id ?? this.state.selectedSectionId,
    };
    this.save();
    this.emit();
    this.showToast("已撤销上一步操作", "success");
  }

  resetDemo(): void {
    this.undoStack.push(structuredClone(this.state.doc));
    const fresh = createInitialDocument();
    this.state = {
      ...this.state,
      doc: fresh,
      selectedSectionId: fresh.sections[0]?.id ?? "",
      inspectorTab: "health",
      preview: null,
      picker: null,
      publish: null,
      toast: null,
    };
    this.save();
    this.emit();
    this.showToast("已恢复本地示例文档", "success");
  }

  showToast(
    message: string,
    tone: ToastState["tone"] = "success",
    action?: { label: string; action: () => void },
  ): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    const toast: ToastState = {
      id: Date.now(),
      message,
      tone,
      actionLabel: action?.label,
      action: action?.action,
    };
    this.state = { ...this.state, toast };
    this.emit();
    this.toastTimer = setTimeout(() => {
      if (this.state.toast?.id === toast.id) {
        this.state = { ...this.state, toast: null };
        this.emit();
      }
    }, 4300);
  }

  dismissToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.state = { ...this.state, toast: null };
    this.emit();
  }

  exportDocument(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      schema: "crossref-studio/1.0",
      document: this.state.doc,
      validation: validateDocument(this.state.doc),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${this.state.doc.code.replace(/[^\w-]+/g, "-")}-crossref.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    this.showToast("交叉引用数据已导出", "success");
  }
}

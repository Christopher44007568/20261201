import { createInitialBook } from "./data.ts";
import { scanBook } from "./scan.ts";
import type {
  AuditTab,
  DeskState,
  IssueKind,
  Note,
  RemovedCitation,
} from "./types.ts";

const STORAGE_KEY = "jiaochou-footnote-desk-v1";

const initialState = (): DeskState => ({
  book: createInitialBook(),
  selectedChapterId: "chapter-2",
  selectedNoteId: "fn-7",
  auditTab: "issues",
  issueFilter: "all",
  lastAction: null,
  savedAt: Date.now(),
});

const isDeskState = (value: unknown): value is DeskState => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<DeskState>;
  return Boolean(
    candidate.book &&
      Array.isArray(candidate.book.chapters) &&
      Array.isArray(candidate.book.notes) &&
      typeof candidate.selectedChapterId === "string",
  );
};

export class DeskStore extends EventTarget {
  private deskState: DeskState;

  constructor() {
    super();
    this.deskState = this.load();
    this.save();
  }

  get state(): Readonly<DeskState> {
    return this.deskState;
  }

  get scan() {
    return scanBook(this.deskState.book);
  }

  get chapter() {
    return (
      this.deskState.book.chapters.find(
        (chapter) => chapter.id === this.deskState.selectedChapterId,
      ) ?? this.deskState.book.chapters[0]
    );
  }

  get selectedNote(): Note | null {
    return (
      this.deskState.book.notes.find(
        (note) => note.id === this.deskState.selectedNoteId,
      ) ?? null
    );
  }

  get pendingNotes(): Note[] {
    const usage = this.scan.usage;
    return this.deskState.book.notes.filter((note) => !usage.get(note.id)?.length);
  }

  get removedCitations(): RemovedCitation[] {
    return this.deskState.book.removedCitations;
  }

  selectChapter(chapterId: string): void {
    const chapter = this.deskState.book.chapters.find((item) => item.id === chapterId);
    if (!chapter) return;
    this.deskState.selectedChapterId = chapterId;
    this.deskState.selectedNoteId = chapter.footnoteIds[0] ?? null;
    this.commit();
  }

  selectNote(noteId: string | null): void {
    this.deskState.selectedNoteId = noteId;
    const note = noteId
      ? this.deskState.book.notes.find((item) => item.id === noteId)
      : null;
    if (note) this.deskState.selectedChapterId = note.chapterId;
    this.commit();
  }

  openNote(noteId: string, tab: AuditTab = "footnotes"): void {
    const note = this.deskState.book.notes.find((item) => item.id === noteId);
    if (!note) return;
    this.deskState.selectedNoteId = noteId;
    this.deskState.selectedChapterId = note.chapterId;
    this.deskState.auditTab = tab;
    this.commit();
  }

  setAuditTab(tab: AuditTab): void {
    this.deskState.auditTab = tab;
    this.commit();
  }

  setIssueFilter(filter: IssueKind | "all"): void {
    this.deskState.issueFilter = filter;
    this.commit();
  }

  removeCitation(
    chapterId: string,
    paragraphId: string,
    segmentIndex: number,
  ): boolean {
    const chapter = this.deskState.book.chapters.find((item) => item.id === chapterId);
    const paragraph = chapter?.paragraphs.find((item) => item.id === paragraphId);
    const segment = paragraph?.segments[segmentIndex];
    if (!chapter || !paragraph || segment?.type !== "cite" || segment.removed) {
      return false;
    }

    const note = this.deskState.book.notes.find((item) => item.id === segment.noteId);
    const now = Date.now();
    segment.removed = true;
    segment.removedAt = now;

    if (!this.deskState.book.removedCitations.some((item) => item.noteId === segment.noteId)) {
      this.deskState.book.removedCitations.push({
        noteId: segment.noteId,
        chapterId,
        paragraphId,
        segmentIndex,
        fallbackNumber: segment.fallbackNumber,
        removedAt: now,
      });
    }

    this.deskState.selectedChapterId = chapterId;
    this.deskState.selectedNoteId = segment.noteId;
    this.deskState.lastAction = note
      ? `已移除正文引用，脚注 ${note.number} 已转入待处理区`
      : "已移除一处孤立引用";
    this.commit();
    return true;
  }

  removeCitationByNoteId(noteId: string): boolean {
    for (const chapter of this.deskState.book.chapters) {
      for (const paragraph of chapter.paragraphs) {
        const segmentIndex = paragraph.segments.findIndex(
          (segment) =>
            segment.type === "cite" &&
            segment.noteId === noteId &&
            !segment.removed,
        );
        if (segmentIndex >= 0) {
          return this.removeCitation(chapter.id, paragraph.id, segmentIndex);
        }
      }
    }
    return false;
  }

  restoreCitation(noteId: string): boolean {
    let restored = false;
    for (const chapter of this.deskState.book.chapters) {
      for (const paragraph of chapter.paragraphs) {
        for (const segment of paragraph.segments) {
          if (
            segment.type === "cite" &&
            segment.noteId === noteId &&
            segment.removed
          ) {
            segment.removed = false;
            delete segment.removedAt;
            this.deskState.selectedChapterId = chapter.id;
            restored = true;
            break;
          }
        }
        if (restored) break;
      }
      if (restored) break;
    }

    if (!restored) return false;

    this.deskState.book.removedCitations =
      this.deskState.book.removedCitations.filter((item) => item.noteId !== noteId);
    const note = this.deskState.book.notes.find((item) => item.id === noteId);
    this.deskState.selectedNoteId = noteId;
    this.deskState.lastAction = note
      ? `已恢复脚注 ${note.number} 的原引用、注文与位置`
      : "已恢复正文引用";
    this.commit();
    return true;
  }

  restoreMostRecentRemoval(): boolean {
    const latest = [...this.deskState.book.removedCitations].sort(
      (a, b) => b.removedAt - a.removedAt,
    )[0];
    return latest ? this.restoreCitation(latest.noteId) : false;
  }

  insertCitation(noteId: string): boolean {
    const note = this.deskState.book.notes.find((item) => item.id === noteId);
    if (!note) return false;
    const chapter = this.deskState.book.chapters.find(
      (item) => item.id === note.chapterId,
    );
    const paragraph = chapter?.paragraphs.at(-1);
    if (!chapter || !paragraph) return false;

    paragraph.segments.push({
      type: "cite",
      noteId,
      fallbackNumber: note.number,
    });
    this.deskState.book.removedCitations =
      this.deskState.book.removedCitations.filter((item) => item.noteId !== noteId);
    this.deskState.selectedChapterId = chapter.id;
    this.deskState.selectedNoteId = noteId;
    this.deskState.lastAction = `已将${note.kind === "endnote" ? "尾注" : "脚注"} ${note.number} 补入本章正文`;
    this.commit();
    return true;
  }

  createDefinitionForCitation(
    chapterId: string,
    paragraphId: string,
    segmentIndex: number,
  ): boolean {
    const chapter = this.deskState.book.chapters.find((item) => item.id === chapterId);
    const paragraph = chapter?.paragraphs.find((item) => item.id === paragraphId);
    const segment = paragraph?.segments[segmentIndex];
    if (!chapter || segment?.type !== "cite") return false;
    if (this.deskState.book.notes.some((item) => item.id === segment.noteId)) {
      return false;
    }

    const note: Note = {
      id: segment.noteId,
      kind: "footnote",
      chapterId,
      number: segment.fallbackNumber ?? String(chapter.footnoteIds.length + 1),
      text: "",
    };
    this.deskState.book.notes.push(note);
    chapter.footnoteIds.push(note.id);
    this.deskState.selectedChapterId = chapterId;
    this.deskState.selectedNoteId = note.id;
    this.deskState.auditTab = "footnotes";
    this.deskState.lastAction = `已为孤立引用 ${note.number} 补建脚注定义`;
    this.commit();
    return true;
  }

  updateNoteText(noteId: string, value: string): void {
    const note = this.deskState.book.notes.find((item) => item.id === noteId);
    if (!note) return;
    note.text = value;
    this.deskState.selectedNoteId = noteId;
    this.deskState.lastAction =
      note.kind === "endnote" ? "尾注说明已保存" : "脚注说明已保存";
    this.commit();
  }

  renumberChapter(chapterId: string): boolean {
    const chapter = this.deskState.book.chapters.find((item) => item.id === chapterId);
    if (!chapter) return false;

    const order: string[] = [];
    for (const paragraph of chapter.paragraphs) {
      for (const segment of paragraph.segments) {
        if (
          segment.type === "cite" &&
          !segment.removed &&
          chapter.footnoteIds.includes(segment.noteId) &&
          !order.includes(segment.noteId)
        ) {
          order.push(segment.noteId);
        }
      }
    }

    order.forEach((noteId, index) => {
      const note = this.deskState.book.notes.find((item) => item.id === noteId);
      if (note) note.number = String(index + 1);
    });

    this.deskState.selectedChapterId = chapterId;
    this.deskState.selectedNoteId = order[0] ?? null;
    this.deskState.lastAction = `${chapter.indexLabel}已按正文顺序重编 ${order.length} 个编号`;
    this.commit();
    return true;
  }

  reset(): void {
    this.deskState = initialState();
    this.commit();
  }

  dismissNotice(): void {
    this.deskState.lastAction = null;
    this.save();
    this.dispatchEvent(new Event("change"));
  }

  private load(): DeskState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return initialState();
      const parsed: unknown = JSON.parse(raw);
      if (!isDeskState(parsed)) return initialState();
      const fallback = initialState();
      return {
        ...fallback,
        ...parsed,
        book: {
          ...fallback.book,
          ...parsed.book,
          removedCitations: parsed.book.removedCitations ?? [],
        },
      };
    } catch {
      return initialState();
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.deskState));
    } catch {
      // The desk remains fully usable if local storage is unavailable.
    }
  }

  private commit(): void {
    this.deskState.savedAt = Date.now();
    this.save();
    this.dispatchEvent(new Event("change"));
  }
}

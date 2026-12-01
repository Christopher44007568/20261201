import type {
  Book,
  CitationLocation,
  Note,
  ProofIssue,
  ScanResult,
} from "./types.ts";

const noteName = (note: Note): string =>
  note.kind === "endnote" ? "尾注" : "脚注";

export const collectCitations = (book: Book): CitationLocation[] => {
  const citations: CitationLocation[] = [];
  for (const chapter of book.chapters) {
    for (const paragraph of chapter.paragraphs) {
      paragraph.segments.forEach((segment, segmentIndex) => {
        if (segment.type === "cite" && !segment.removed) {
          citations.push({
            noteId: segment.noteId,
            chapterId: chapter.id,
            paragraphId: paragraph.id,
            segmentIndex,
            fallbackNumber: segment.fallbackNumber,
          });
        }
      });
    }
  }
  return citations;
};

export const scanBook = (book: Book): ScanResult => {
  const issues: ProofIssue[] = [];
  const citations = collectCitations(book);
  const notesById = new Map(book.notes.map((note) => [note.id, note]));
  const chaptersById = new Map(book.chapters.map((chapter) => [chapter.id, chapter]));
  const usage = new Map<string, CitationLocation[]>();

  for (const citation of citations) {
    const group = usage.get(citation.noteId) ?? [];
    group.push(citation);
    usage.set(citation.noteId, group);

    if (!notesById.has(citation.noteId)) {
      const chapter = chaptersById.get(citation.chapterId);
      issues.push({
        id: `orphan-reference-${citation.chapterId}-${citation.paragraphId}-${citation.segmentIndex}`,
        kind: "orphan-reference",
        severity: "error",
        title: `孤立引用 ${citation.fallbackNumber ?? "?"}`,
        detail: `${chapter?.indexLabel ?? "本章"}正文中的引用没有对应的脚注定义。`,
        chapterId: citation.chapterId,
        paragraphId: citation.paragraphId,
        segmentIndex: citation.segmentIndex,
      });
    }
  }

  for (const note of book.notes) {
    if (!(usage.get(note.id)?.length)) {
      issues.push({
        id: `dangling-note-${note.id}`,
        kind: "dangling-note",
        severity: "warning",
        title: `${noteName(note)} ${note.number} 暂无对应引用`,
        detail: `该${noteName(note)}保留在待处理区，可恢复原引用后重新归位。`,
        chapterId: note.chapterId,
        noteId: note.id,
      });
    }

    if (!note.text.trim()) {
      const chapter = chaptersById.get(note.chapterId);
      issues.push({
        id: `missing-text-${note.id}`,
        kind: "missing-text",
        severity: "error",
        title: `${noteName(note)} ${note.number} 缺少说明`,
        detail: `${chapter?.indexLabel ?? "本章"}的这处${noteName(note)}只有编号，尚无注文内容。`,
        chapterId: note.chapterId,
        noteId: note.id,
      });
    }
  }

  const groups = new Map<string, Note[]>();
  for (const note of book.notes) {
    const scope = note.kind === "endnote" ? "endnotes" : note.chapterId;
    const key = `${note.kind}:${scope}:${note.number.trim()}`;
    const group = groups.get(key) ?? [];
    group.push(note);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const first = group[0];
    const chapter = chaptersById.get(first.chapterId);
    const names = group.map((note) => `${noteName(note)} ${note.number}`).join("、");
    issues.push({
      id: `duplicate-number-${first.kind}-${first.chapterId}-${first.number}`,
      kind: "duplicate-number",
      severity: "warning",
      title: `编号 ${first.number} 重复`,
      detail: `${chapter?.indexLabel ?? "尾注清单"}中 ${names} 使用了同一编号。`,
      chapterId: first.chapterId,
      noteId: first.id,
    });
  }

  const rank = {
    "orphan-reference": 0,
    "missing-text": 1,
    "dangling-note": 2,
    "duplicate-number": 3,
  };

  issues.sort(
    (a, b) =>
      rank[a.kind] - rank[b.kind] ||
      a.chapterId.localeCompare(b.chapterId) ||
      a.title.localeCompare(b.title, "zh-CN"),
  );

  return { issues, citations, usage };
};

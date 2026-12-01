import { sampleWorkspace } from "./sample";
import type {
  Annotation,
  DocumentModel,
  Excerpt,
  ExcerptDraft,
  IntegrityReport,
  Tag,
  Workspace
} from "./types";
import {
  deepClone,
  descendantsOf,
  findCycles,
  isDescendant,
  nextAnnotationLabel,
  uid,
  validTagIds
} from "./utils";

const STORAGE_KEY = "margin-workspace-v1";

type Listener = (workspace: Workspace) => void;
type Result = { ok: boolean; message: string };
type TagSpec = { name: string; excerptIds: string[] };

export class WorkspaceStore {
  state: Workspace;
  private listeners = new Set<Listener>();
  private undoState: { label: string; snapshot: Workspace } | null = null;

  constructor() {
    this.state = this.load();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.persist();
    for (const listener of this.listeners) listener(this.state);
  }

  private load(): Workspace {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return deepClone(sampleWorkspace);
      const parsed = JSON.parse(raw) as Workspace;
      if (!parsed.document?.pages?.length || !Array.isArray(parsed.tags)) {
        return deepClone(sampleWorkspace);
      }
      return parsed;
    } catch {
      return deepClone(sampleWorkspace);
    }
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  private capture(label: string): void {
    this.undoState = { label, snapshot: deepClone(this.state) };
  }

  get undoLabel(): string | null {
    return this.undoState?.label ?? null;
  }

  undo(): Result {
    if (!this.undoState) return { ok: false, message: "没有可撤销的操作" };
    const label = this.undoState.label;
    this.state = this.undoState.snapshot;
    this.undoState = null;
    this.emit();
    return { ok: true, message: `已撤销「${label}」` };
  }

  reset(): void {
    this.capture("恢复示例数据");
    this.state = deepClone(sampleWorkspace);
    this.emit();
  }

  getTag(tagId: string): Tag | undefined {
    return this.state.tags.find((tag) => tag.id === tagId);
  }

  getExcerpt(excerptId: string): Excerpt | undefined {
    return this.state.excerpts.find((excerpt) => excerpt.id === excerptId);
  }

  getAnnotation(annotationId: string | null): Annotation | undefined {
    if (!annotationId) return undefined;
    return this.state.annotations.find((annotation) => annotation.id === annotationId);
  }

  directCount(tagId: string): number {
    return this.state.excerpts.filter((excerpt) => excerpt.tagIds.includes(tagId)).length;
  }

  treeCount(tagId: string): number {
    const ids = new Set([tagId, ...descendantsOf(this.state.tags, tagId).map((tag) => tag.id)]);
    return this.state.excerpts.filter((excerpt) => excerpt.tagIds.some((id) => ids.has(id))).length;
  }

  tagExcerpts(tagId: string, includeChildren = false): Excerpt[] {
    const ids = new Set([tagId]);
    if (includeChildren) {
      descendantsOf(this.state.tags, tagId).forEach((tag) => ids.add(tag.id));
    }
    return this.state.excerpts
      .filter((excerpt) => excerpt.tagIds.some((id) => ids.has(id)))
      .sort((a, b) => b.sourcePage - a.sourcePage || b.createdAt - a.createdAt);
  }

  createTag(name: string, parentId: string | null, color?: string): Result {
    const clean = name.trim();
    if (!clean) return { ok: false, message: "标签名称不能为空" };
    if (this.state.tags.some((tag) => tag.name === clean && tag.parentId === parentId)) {
      return { ok: false, message: "同一层级下已有同名标签" };
    }
    const parent = parentId ? this.getTag(parentId) : undefined;
    const tag: Tag = {
      id: uid("tag"),
      name: clean,
      parentId,
      color: color ?? parent?.color ?? "#3d6b5d",
      createdAt: Date.now()
    };
    this.capture(`新建标签「${clean}」`);
    this.state.tags.push(tag);
    this.emit();
    return { ok: true, message: `已新建「${clean}」` };
  }

  renameTag(tagId: string, name: string): Result {
    const tag = this.getTag(tagId);
    const clean = name.trim();
    if (!tag) return { ok: false, message: "找不到该标签" };
    if (!clean) return { ok: false, message: "标签名称不能为空" };
    if (
      this.state.tags.some(
        (candidate) => candidate.id !== tagId && candidate.parentId === tag.parentId && candidate.name === clean
      )
    ) {
      return { ok: false, message: "同一层级下已有同名标签" };
    }
    this.capture(`重命名「${tag.name}」`);
    tag.name = clean;
    this.emit();
    return { ok: true, message: `已重命名为「${clean}」` };
  }

  moveTags(tagIds: string[], parentId: string | null): Result {
    const uniqueIds = [...new Set(tagIds)];
    if (!uniqueIds.length) return { ok: false, message: "请先选择标签" };
    if (parentId && uniqueIds.includes(parentId)) {
      return { ok: false, message: "不能把标签移动到自己下面" };
    }
    for (const id of uniqueIds) {
      const tag = this.getTag(id);
      if (!tag) return { ok: false, message: "所选标签已不存在" };
      if (parentId && isDescendant(this.state.tags, id, parentId)) {
        return { ok: false, message: `不能把「${tag.name}」移动到自己的下级` };
      }
      if (parentId) {
        const conflict = this.state.tags.find(
          (candidate) =>
            candidate.parentId === parentId &&
            candidate.name === tag.name &&
            !uniqueIds.includes(candidate.id)
        );
        if (conflict) return { ok: false, message: `目标层级已有同名标签「${tag.name}」` };
      }
    }
    const targetName = parentId ? this.getTag(parentId)?.name ?? "目标层级" : "顶级";
    this.capture(`批量移动 ${uniqueIds.length} 个标签`);
    for (const id of uniqueIds) {
      const tag = this.getTag(id);
      if (tag) tag.parentId = parentId;
    }
    const cycles = findCycles(this.state.tags);
    if (cycles.length) {
      this.state = this.undoState?.snapshot ?? this.state;
      this.undoState = null;
      return { ok: false, message: "检测到循环层级，移动已取消" };
    }
    this.emit();
    return { ok: true, message: `已将 ${uniqueIds.length} 个标签移至「${targetName}」` };
  }

  mergeTags(sourceId: string, targetId: string): Result {
    const source = this.getTag(sourceId);
    const target = this.getTag(targetId);
    if (!source || !target) return { ok: false, message: "合并标签不存在" };
    if (source.id === target.id) return { ok: false, message: "不能合并同一个标签" };
    if (isDescendant(this.state.tags, source.id, target.id)) {
      return { ok: false, message: "不能合并到自己的下级标签；请先调整层级" };
    }
    const sourceExcerpts = this.tagExcerpts(source.id);
    this.capture(`合并「${source.name}」到「${target.name}」`);
    for (const tag of this.state.tags) {
      if (tag.parentId === source.id) tag.parentId = target.id;
    }
    for (const excerpt of this.state.excerpts) {
      if (!excerpt.tagIds.includes(source.id)) continue;
      excerpt.tagIds = [...new Set(excerpt.tagIds.map((id) => (id === source.id ? target.id : id)))];
      excerpt.updatedAt = Date.now();
    }
    this.state.tags = this.state.tags.filter((tag) => tag.id !== source.id);
    this.emit();
    return {
      ok: true,
      message: `已合并「${source.name}」，${sourceExcerpts.length} 条摘录与来源全部保留`
    };
  }

  splitTag(sourceId: string, specs: TagSpec[]): Result {
    const source = this.getTag(sourceId);
    if (!source) return { ok: false, message: "找不到要拆分的标签" };
    const cleanSpecs = specs.map((spec) => ({ ...spec, name: spec.name.trim() }));
    if (!cleanSpecs.length || cleanSpecs.some((spec) => !spec.name)) {
      return { ok: false, message: "请至少创建一个子标签并填写名称" };
    }
    if (new Set(cleanSpecs.map((spec) => spec.name)).size !== cleanSpecs.length) {
      return { ok: false, message: "子标签名称不能重复" };
    }
    const existingNames = new Set(
      this.state.tags.filter((tag) => tag.parentId === source.id).map((tag) => tag.name)
    );
    const conflict = cleanSpecs.find((spec) => existingNames.has(spec.name));
    if (conflict) return { ok: false, message: `子标签「${conflict.name}」已存在` };
    const assigned = cleanSpecs.flatMap((spec) => spec.excerptIds);
    if (!assigned.length) return { ok: false, message: "请至少选择一条摘录移入子标签" };
    if (new Set(assigned).size !== assigned.length) {
      return { ok: false, message: "同一条摘录不能同时拆入多个子标签" };
    }
    const directIds = new Set(this.tagExcerpts(source.id).map((excerpt) => excerpt.id));
    if (assigned.some((id) => !directIds.has(id))) {
      return { ok: false, message: "所选摘录不属于该标签" };
    }
    this.capture(`拆分「${source.name}」`);
    for (const spec of cleanSpecs) {
      const child: Tag = {
        id: uid("tag"),
        name: spec.name,
        parentId: source.id,
        color: source.color,
        createdAt: Date.now()
      };
      this.state.tags.push(child);
      for (const excerptId of spec.excerptIds) {
        const excerpt = this.getExcerpt(excerptId);
        if (!excerpt) continue;
        excerpt.tagIds = [...new Set(excerpt.tagIds.filter((id) => id !== source.id).concat(child.id))];
        excerpt.updatedAt = Date.now();
      }
    }
    this.emit();
    return {
      ok: true,
      message: `已拆分为 ${cleanSpecs.length} 个子标签，移动 ${assigned.length} 条摘录`
    };
  }

  deleteTag(tagId: string): Result {
    const tag = this.getTag(tagId);
    if (!tag) return { ok: false, message: "找不到该标签" };
    this.capture(`删除标签「${tag.name}」`);
    for (const child of this.state.tags) {
      if (child.parentId === tagId) child.parentId = tag.parentId;
    }
    let orphaned = 0;
    for (const excerpt of this.state.excerpts) {
      if (!excerpt.tagIds.includes(tagId)) continue;
      excerpt.tagIds = excerpt.tagIds.filter((id) => id !== tagId);
      if (!excerpt.tagIds.length) orphaned += 1;
      excerpt.updatedAt = Date.now();
    }
    this.state.tags = this.state.tags.filter((item) => item.id !== tagId);
    this.emit();
    return {
      ok: true,
      message: orphaned
        ? `已删除「${tag.name}」，${orphaned} 条无标签摘录进入待处理区`
        : `已删除「${tag.name}」，摘录仍保留在其他标签`
    };
  }

  assignTag(excerptId: string, tagId: string, makeUndo = true): Result {
    const excerpt = this.getExcerpt(excerptId);
    const tag = this.getTag(tagId);
    if (!excerpt || !tag) return { ok: false, message: "摘录或标签不存在" };
    if (excerpt.tagIds.includes(tagId)) {
      return { ok: false, message: `「${tag.name}」已包含这条摘录，未重复添加` };
    }
    if (makeUndo) this.capture(`整理摘录到「${tag.name}」`);
    excerpt.tagIds.push(tagId);
    excerpt.updatedAt = Date.now();
    this.emit();
    return { ok: true, message: `已加入「${tag.name}」` };
  }

  removeTagFromExcerpt(excerptId: string, tagId: string): Result {
    const excerpt = this.getExcerpt(excerptId);
    const tag = this.getTag(tagId);
    if (!excerpt || !tag) return { ok: false, message: "摘录或标签不存在" };
    this.capture(`从「${tag.name}」移除摘录`);
    excerpt.tagIds = excerpt.tagIds.filter((id) => id !== tagId);
    excerpt.updatedAt = Date.now();
    this.emit();
    return {
      ok: true,
      message: excerpt.tagIds.length ? `已从「${tag.name}」移除` : "摘录已在待处理区等待归类"
    };
  }

  createExcerpt(draft: ExcerptDraft, tagIds: string[], note: string): Result {
    if (!draft.quote.trim()) return { ok: false, message: "请选择一段正文" };
    let annotationId: string | null = null;
    const cleanNote = note.trim();
    if (cleanNote) {
      const annotation: Annotation = {
        id: uid("note"),
        label: nextAnnotationLabel(this.state),
        note: cleanNote,
        createdAt: Date.now()
      };
      annotationId = annotation.id;
      this.state.annotations.push(annotation);
    }
    this.capture("新增摘录");
    this.state.excerpts.push({
      id: uid("ex"),
      tagIds: validTagIds(this.state, tagIds),
      ...draft,
      annotationId,
      anchorStatus: "ok",
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    this.emit();
    return { ok: true, message: "摘录已保存，并保留来源页码" };
  }

  deleteExcerpt(excerptId: string): Result {
    const excerpt = this.getExcerpt(excerptId);
    if (!excerpt) return { ok: false, message: "摘录不存在" };
    this.capture("删除摘录");
    this.state.excerpts = this.state.excerpts.filter((item) => item.id !== excerptId);
    this.emit();
    return { ok: true, message: "摘录已删除，可使用撤销恢复" };
  }

  updateAnnotation(annotationId: string, note: string): Result {
    const annotation = this.state.annotations.find((item) => item.id === annotationId);
    if (!annotation) return { ok: false, message: "批注不存在" };
    this.capture("编辑批注");
    annotation.note = note.trim();
    this.emit();
    return { ok: true, message: "批注已更新" };
  }

  editPage(pageNumber: number, paragraphs: string[]): Result {
    const page = this.state.document.pages.find((item) => item.number === pageNumber);
    if (!page) return { ok: false, message: "找不到该页" };
    const clean = paragraphs.map((item) => item.trim()).filter(Boolean);
    if (!clean.length) return { ok: false, message: "页面正文不能为空" };
    this.capture(`编辑第 ${pageNumber} 页`);
    page.paragraphs = clean;
    const invalid = this.reconcileAnchors();
    this.emit();
    return {
      ok: true,
      message: invalid
        ? `正文已保存，${invalid} 条摘录锚点失效并进入待处理提示`
        : "正文已保存，所有摘录锚点均已重新定位"
    };
  }

  private reconcileAnchors(): number {
    let invalid = 0;
    for (const excerpt of this.state.excerpts) {
      const exactPage = this.state.document.pages.find((page) => page.number === excerpt.page);
      if (
        exactPage &&
        exactPage.paragraphs[excerpt.paragraph]?.slice(excerpt.start, excerpt.end) === excerpt.quote
      ) {
        excerpt.anchorStatus = "ok";
        continue;
      }
      const matches: Array<{ page: number; paragraph: number; start: number }> = [];
      for (const page of this.state.document.pages) {
        page.paragraphs.forEach((text, paragraph) => {
          let index = text.indexOf(excerpt.quote);
          while (index >= 0) {
            matches.push({ page: page.number, paragraph, start: index });
            index = text.indexOf(excerpt.quote, index + 1);
          }
        });
      }
      if (!matches.length) {
        excerpt.anchorStatus = "invalid";
        invalid += 1;
        continue;
      }
      matches.sort(
        (a, b) =>
          Math.abs(a.page - excerpt.page) * 1000 +
          Math.abs(a.start - excerpt.start) -
          (Math.abs(b.page - excerpt.page) * 1000 + Math.abs(b.start - excerpt.start))
      );
      const match = matches[0];
      excerpt.page = match.page;
      excerpt.paragraph = match.paragraph;
      excerpt.start = match.start;
      excerpt.end = match.start + excerpt.quote.length;
      excerpt.anchorStatus = "ok";
    }
    return invalid;
  }

  integrity(): IntegrityReport {
    const duplicateMembers: IntegrityReport["duplicateMembers"] = [];
    for (const excerpt of this.state.excerpts) {
      const seen = new Set<string>();
      for (const tagId of excerpt.tagIds) {
        if (seen.has(tagId)) duplicateMembers.push({ excerptId: excerpt.id, tagId });
        seen.add(tagId);
      }
    }
    return {
      cycles: findCycles(this.state.tags),
      duplicateMembers,
      invalidAnchors: this.state.excerpts
        .filter((excerpt) => excerpt.anchorStatus === "invalid")
        .map((excerpt) => excerpt.id),
      orphanExcerpts: this.state.excerpts
        .filter((excerpt) => validTagIds(this.state, excerpt.tagIds).length === 0)
        .map((excerpt) => excerpt.id)
    };
  }

  updateDocumentMeta(patch: Partial<Pick<DocumentModel, "title" | "subtitle" | "author">>): void {
    Object.assign(this.state.document, patch);
    this.emit();
  }
}

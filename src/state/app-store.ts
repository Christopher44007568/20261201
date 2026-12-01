import type { CorpusIndex, Issue, RebuildResult } from '../core/types.js';
import { loadInputs, safeParseJson } from '../core/loader.js';
import { rebuildCorpus } from '../core/rebuild.js';
import { buildIndex } from '../core/export.js';
import { SearchEngine } from '../core/search.js';

export interface LoadedFile {
  name: string;
  size: number;
}

export interface SourceState {
  raw: unknown | undefined;
  file: LoadedFile | null;
}

type Listener = () => void;

/**
 * 极简响应式存储：所有数据仅保存在浏览器内存中，
 * 不写入 localStorage/IndexedDB，不发起任何网络请求。
 */
export class AppStore {
  readonly sources: Record<'chapters' | 'paragraphs' | 'files', SourceState> = {
    chapters: { raw: undefined, file: null },
    paragraphs: { raw: undefined, file: null },
    files: { raw: undefined, file: null },
  };

  result: RebuildResult | null = null;
  index: CorpusIndex | null = null;
  readonly searchEngine = new SearchEngine();
  indexBuildMs = 0;
  rebuildMs = 0;
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  async loadSource(kind: 'chapters' | 'paragraphs' | 'files', file: File): Promise<void> {
    const text = await file.text();
    const parseIssues: Issue[] = [];
    const raw = safeParseJson(text, file.name, parseIssues);
    this.sources[kind] = {
      raw,
      file: { name: file.name, size: file.size },
    };
    this.emit();
    if (parseIssues.length > 0) {
      // 解析错误暂存，rebuild 时并入问题清单。
      this.pendingParseIssues = [...this.pendingParseIssues, ...parseIssues];
      this.emit();
    }
  }

  private pendingParseIssues: Issue[] = [];

  clearSource(kind: 'chapters' | 'paragraphs' | 'files'): void {
    this.sources[kind] = { raw: undefined, file: null };
    this.result = null;
    this.index = null;
    this.emit();
  }

  clearAll(): void {
    for (const kind of ['chapters', 'paragraphs', 'files'] as const) {
      this.sources[kind] = { raw: undefined, file: null };
    }
    this.result = null;
    this.index = null;
    this.pendingParseIssues = [];
    this.emit();
  }

  loadDirect(inputs: Parameters<typeof rebuildCorpus>[0]): void {
    this.pendingParseIssues = [];
    const started = performance.now();
    this.result = rebuildCorpus(inputs);
    this.rebuildMs = performance.now() - started;
    this.index = buildIndex(this.result);
    this.buildSearchIndex();
    this.emit();
  }

  runRebuild(): void {
    const { inputs, issues } = loadInputs({
      chaptersRaw: this.sources.chapters.raw,
      paragraphsRaw: this.sources.paragraphs.raw,
      filesRaw: this.sources.files.raw,
    });
    const started = performance.now();
    this.result = rebuildCorpus(inputs, [...this.pendingParseIssues, ...issues]);
    this.rebuildMs = performance.now() - started;
    this.index = buildIndex(this.result);
    this.pendingParseIssues = [];
    this.buildSearchIndex();
    this.emit();
  }

  private buildSearchIndex(): void {
    if (!this.result) return;
    const started = performance.now();
    this.searchEngine.build(
      this.result.paragraphs.map((paragraph) => ({
        id: paragraph.id,
        text: `${paragraph.id} ${paragraph.hash ?? ''} ${paragraph.text}`,
      })),
    );
    this.indexBuildMs = performance.now() - started;
  }
}

export const appStore = new AppStore();

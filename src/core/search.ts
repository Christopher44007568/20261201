export interface SearchableDocument {
  id: string;
  /** 用于检索的可搜索文本（段落正文 + 标题字段等） */
  text: string;
}

export interface SearchHit {
  id: string;
  score: number;
}

const isCJK = (code: number): boolean =>
  (code >= 0x4e00 && code <= 0x9fff) ||
  (code >= 0x3400 && code <= 0x4dbf) ||
  (code >= 0x3040 && code <= 0x30ff);

/**
 * 分词策略：
 * - 连续拉丁/数字字符整体作为一个 token（小写）；
 * - CJK 字符逐字作为 unigram，相邻两字生成 bigram，兼顾中文短词与子串匹配。
 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const lower = text.toLowerCase();
  let latin = '';
  let previousCJK: string | null = null;

  const flushLatin = (): void => {
    if (latin) {
      tokens.push(latin);
      latin = '';
    }
  };

  for (const char of lower) {
    const code = char.codePointAt(0) ?? 0;
    if (isCJK(code)) {
      flushLatin();
      tokens.push(char);
      if (previousCJK !== null) {
        tokens.push(previousCJK + char);
      }
      previousCJK = char;
    } else if (/\p{L}|\p{N}/u.test(char)) {
      latin += char;
      previousCJK = null;
    } else {
      flushLatin();
      previousCJK = null;
    }
  }
  flushLatin();
  return tokens;
}

/**
 * 内存倒排索引。使用 Map<term, Map<docId, tf>>，
 * 10 万短段落规模下构建为单次 O(总 token 数)，查询为 O(查询 token 命中量)。
 */
export class SearchEngine {
  /** term -> 命中的数字 docId 列表（紧凑扁平数组，构建期允许重复） */
  private postings: Record<string, number[]> = Object.create(null);
  /** 与 postings 并行存储的词频，避免嵌套对象的高成本写入 */
  private frequencies: Record<string, number[]> = Object.create(null);
  /** docId -> 字符串文档 id */
  private idByIndex: string[] = [];
  /** 查询期复用的代际标记，避免每次检索分配大数组 */
  private matchMarks = new Uint32Array(0);
  private markGeneration = 0;
  private readonly docIds: string[] = [];
  private readonly docTexts = new Map<string, string>();
  private built = false;

  build(documents: SearchableDocument[]): void {
    this.postings = Object.create(null);
    this.frequencies = Object.create(null);
    this.idByIndex = [];
    this.matchMarks = new Uint32Array(documents.length);
    this.markGeneration = 0;
    this.docIds.length = 0;
    this.docTexts.clear();
    let docIndex = 0;
    for (const document of documents) {
      if (this.docTexts.has(document.id)) continue;
      this.docIds.push(document.id);
      this.docTexts.set(document.id, document.text);
      this.idByIndex.push(document.id);
      const localFrequencies = new Map<string, number>();
      for (const token of tokenize(document.text)) {
        localFrequencies.set(token, (localFrequencies.get(token) ?? 0) + 1);
      }
      for (const [token, frequency] of localFrequencies) {
        let posting = this.postings[token];
        if (!posting) {
          posting = [];
          this.postings[token] = posting;
          this.frequencies[token] = [];
        }
        posting.push(docIndex);
        this.frequencies[token].push(frequency);
      }
      docIndex += 1;
    }
    this.matchMarks = new Uint32Array(this.idByIndex.length);
    this.built = true;
  }

  get size(): number {
    return this.docIds.length;
  }

  get isReady(): boolean {
    return this.built;
  }

  /**
   * 检索：AND 语义（所有查询 token 都需命中），按 tf 总和排序。
   * limit 控制返回数量，配合 UI 虚拟滚动避免一次渲染上万节点。
   */
  search(query: string, limit = 200): SearchHit[] {
    const trimmed = query.trim();
    if (!this.built || trimmed === '') {
      return this.docIds.slice(0, limit).map((id) => ({ id, score: 0 }));
    }
    const queryTokens = [...new Set(tokenize(trimmed))];
    if (queryTokens.length === 0) {
      return this.docIds.slice(0, limit).map((id) => ({ id, score: 0 }));
    }

    // 从最小的 posting 起步做 AND 交集，只遍历候选集合而不是全部文档。
    const ordered = queryTokens
      .map((token) => ({ token, posting: this.postings[token] }))
      .filter((entry): entry is { token: string; posting: number[] } => Boolean(entry.posting))
      .sort((a, b) => a.posting.length - b.posting.length);
    if (ordered.length !== queryTokens.length) return [];

    this.markGeneration += 1;
    const mark = this.markGeneration;
    const scores = new Float64Array(this.idByIndex.length);
    const [seed, ...rest] = ordered;
    const seedFrequencies = this.frequencies[seed.token];
    for (let index = 0; index < seed.posting.length; index += 1) {
      const docIndex = seed.posting[index];
      this.matchMarks[docIndex] = mark;
      scores[docIndex] = seedFrequencies[index];
    }

    for (const { token, posting } of rest) {
      const tokenFrequencies = this.frequencies[token];
      this.markGeneration += 1;
      const nextMark = this.markGeneration;
      for (let index = 0; index < posting.length; index += 1) {
        this.matchMarks[posting[index]] = nextMark;
      }
      for (let docIndex = 0; docIndex < scores.length; docIndex += 1) {
        if (scores[docIndex] === 0) continue;
        if (this.matchMarks[docIndex] !== nextMark) {
          scores[docIndex] = 0;
        }
      }
      for (let index = 0; index < posting.length; index += 1) {
        const docIndex = posting[index];
        if (scores[docIndex] > 0) {
          scores[docIndex] += tokenFrequencies[index];
        }
      }
    }

    const hits: SearchHit[] = [];
    for (let docIndex = 0; docIndex < scores.length; docIndex += 1) {
      if (scores[docIndex] > 0) {
        hits.push({ id: this.idByIndex[docIndex], score: scores[docIndex] });
      }
    }
    return hits
      .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id.localeCompare(b.id)))
      .slice(0, limit);
  }
}

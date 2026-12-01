import type {
  CorpusInputs,
  InputChapter,
  InputFile,
  InputParagraph,
  Issue,
} from './types.js';

type SourceKind = 'chapters' | 'paragraphs' | 'files';

const WRAPPER_KEYS: Record<SourceKind, string[]> = {
  chapters: ['chapters', 'chapterList', 'data', 'items', 'records'],
  paragraphs: ['paragraphs', 'paragraphIndex', 'data', 'items', 'records'],
  files: ['files', 'fileList', 'manifest', 'data', 'items', 'records'],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 从任意 JSON 结构中提取数组。
 * 支持：裸数组、{data: [...]}、{chapters: [...]} 等包装键。
 */
function extractArray(raw: unknown, kind: SourceKind, issues: Issue[]): unknown[] {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (isRecord(raw)) {
    for (const key of WRAPPER_KEYS[kind]) {
      const candidate = raw[key];
      if (Array.isArray(candidate)) {
        return candidate;
      }
    }
  }
  issues.push({
    code: 'PARSE_ERROR',
    severity: 'error',
    message: `${kind} 来源无法解析为数组，已按空集合处理`,
    refs: { extra: typeof raw },
  });
  return [];
}

function toRecord(item: unknown, kind: SourceKind, index: number, issues: Issue[]): Record<string, unknown> | null {
  if (isRecord(item)) {
    return item;
  }
  issues.push({
    code: 'PARSE_ERROR',
    severity: 'warning',
    message: `${kind}[${index}] 不是对象，已跳过`,
    refs: { extra: String(item).slice(0, 80) },
  });
  return null;
}

function requireId(
  record: Record<string, unknown>,
  kind: SourceKind,
  index: number,
  issues: Issue[],
): string | null {
  const rawId = record.id ?? record.chapterId ?? record.paragraphId ?? record.fileId;
  if (rawId === undefined || rawId === null || rawId === '') {
    issues.push({
      code: 'PARSE_ERROR',
      severity: 'warning',
      message: `${kind}[${index}] 缺少 id，已跳过`,
      refs: {},
    });
    return null;
  }
  return String(rawId);
}

export interface RawSources {
  chaptersRaw?: unknown;
  paragraphsRaw?: unknown;
  filesRaw?: unknown;
}

/**
 * 解析三个 JSON 来源。任何一个来源缺失都允许（以空集合重建），
 * 解析问题以 Issue 形式返回而不是抛异常。
 */
export function loadInputs(sources: RawSources): { inputs: CorpusInputs; issues: Issue[] } {
  const issues: Issue[] = [];

  const chapters: InputChapter[] = [];
  const paragraphs: InputParagraph[] = [];
  const files: InputFile[] = [];

  extractArray(sources.chaptersRaw, 'chapters', issues).forEach((item, index) => {
    const record = toRecord(item, 'chapters', index, issues);
    if (!record) return;
    const id = requireId(record, 'chapters', index, issues);
    if (!id) return;
    chapters.push({ ...record, id } as InputChapter);
  });

  extractArray(sources.paragraphsRaw, 'paragraphs', issues).forEach((item, index) => {
    const record = toRecord(item, 'paragraphs', index, issues);
    if (!record) return;
    const id = requireId(record, 'paragraphs', index, issues);
    if (!id) return;
    paragraphs.push({ ...record, id } as InputParagraph);
  });

  extractArray(sources.filesRaw, 'files', issues).forEach((item, index) => {
    const record = toRecord(item, 'files', index, issues);
    if (!record) return;
    const id = requireId(record, 'files', index, issues);
    if (!id) return;
    files.push({ ...record, id } as InputFile);
  });

  return { inputs: { chapters, paragraphs, files }, issues };
}

export function safeParseJson(text: string, label: string, issues: Issue[]): unknown | undefined {
  try {
    return JSON.parse(text);
  } catch (error) {
    issues.push({
      code: 'PARSE_ERROR',
      severity: 'error',
      message: `${label} JSON 解析失败：${error instanceof Error ? error.message : String(error)}`,
      refs: {},
    });
    return undefined;
  }
}

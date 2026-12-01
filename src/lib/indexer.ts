import {
  isAnchorOnlyLine,
  parseBlockTemplate,
  scanHeadings
} from './markdown';
import { contentKey, hashString } from './hash';
import type {
  Chapter,
  DocumentBlock,
  DocumentIndex,
  HeadingRecord,
  HeadingToken,
  IndexInput,
  ParsedBlockTemplate,
  ReferenceRecord
} from './types';

const templateCache = new WeakMap<
  DocumentIndex,
  Map<string, ParsedBlockTemplate>
>();

interface Segment {
  startLine: number;
  endLine: number;
  raw: string;
  kind: 'preamble' | 'section';
  cacheKey: string;
}

function normalizeLookup(value: string): string {
  return value.normalize('NFKC').trim().toLocaleLowerCase();
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function allocateId(
  baseValue: string,
  used: Set<string>,
  reserved: Set<string>,
  allowReserved: boolean
): string {
  const base = baseValue.trim() || 'section';
  let candidate = base;
  let suffix = 2;

  while (used.has(candidate) || (!allowReserved && reserved.has(candidate))) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  used.add(candidate);
  return candidate;
}

function splitSegments(text: string): Segment[] {
  const lines = text.split('\n');
  const scanned = scanHeadings(lines);
  const segments: Segment[] = [];
  const firstHeadingLine = scanned[0]?.startLine ?? lines.length;

  if (firstHeadingLine > 0 || scanned.length === 0) {
    const raw = lines.slice(0, firstHeadingLine).join('\n');
    if (raw || scanned.length === 0) {
      segments.push({
        startLine: 0,
        endLine: firstHeadingLine,
        raw,
        kind: 'preamble',
        cacheKey: `preamble:${contentKey(raw)}`
      });
    }
  }

  for (let index = 0; index < scanned.length; index += 1) {
    const startLine = scanned[index].startLine;
    const endLine = scanned[index + 1]?.startLine ?? lines.length;
    const raw = lines.slice(startLine, endLine).join('\n');

    segments.push({
      startLine,
      endLine,
      raw,
      kind: 'section',
      cacheKey: `section:${contentKey(raw)}`
    });
  }

  return segments;
}

function buildBlocks(
  segments: Segment[],
  cache: Map<string, ParsedBlockTemplate>
): {
  blocks: DocumentBlock[];
  parsedSections: number;
  reusedSections: number;
} {
  let parsedSections = 0;
  let reusedSections = 0;

  const blocks = segments.map((segment, index) => {
    let template = cache.get(segment.cacheKey);

    if (template) {
      if (segment.kind === 'section') {
        reusedSections += 1;
      }
    } else {
      template = parseBlockTemplate(segment.raw, segment.kind);
      cache.set(segment.cacheKey, template);
      if (segment.kind === 'section') {
        parsedSections += 1;
      }
    }

    return {
      ...template,
      index,
      startLine: segment.startLine,
      endLine: segment.endLine
    };
  });

  return { blocks, parsedSections, reusedSections };
}

function isEmptySection(body: string): boolean {
  return body
    .replace(/\{\{\s*toc\s*\}\}/gi, '')
    .split('\n')
    .filter((line) => !isAnchorOnlyLine(line))
    .join('')
    .trim().length === 0;
}

interface HeadingDraft {
  token: HeadingToken;
  block: DocumentBlock;
  id: string;
}

function assignIds(
  sectionBlocks: DocumentBlock[]
): HeadingDraft[] {
  const reserved = new Set<string>();
  const autoBaseCounts = new Map<string, number>();
  const parentPath = new Map<number, string[]>();
  const pathStack: Array<{ level: number; title: string }> = [];

  for (const block of sectionBlocks) {
    const token = block.heading;
    if (!token) continue;

    if (token?.explicitId) {
      reserved.add(token.explicitId);
    }
    if (token?.legacyId) {
      reserved.add(token.legacyId);
    }
    if (!token.explicitId && !token.legacyId) {
      autoBaseCounts.set(
        token.baseSlug,
        (autoBaseCounts.get(token.baseSlug) ?? 0) + 1
      );
    }

    while (
      pathStack.length > 0 &&
      pathStack[pathStack.length - 1].level >= token.level
    ) {
      pathStack.pop();
    }
    parentPath.set(block.index, pathStack.map((entry) => entry.title));
    pathStack.push({ level: token.level, title: token.title });
  }

  const used = new Set<string>();
  const drafts: HeadingDraft[] = [];

  for (const block of sectionBlocks) {
    const token = block.heading;
    if (!token) {
      continue;
    }

    const explicit = token.explicitId ?? token.legacyId;
    let base = explicit ?? token.baseSlug;

    if (
      !explicit &&
      (autoBaseCounts.get(token.baseSlug) ?? 0) > 1
    ) {
      const context = [
        ...(parentPath.get(block.index) ?? []),
        block.body.trim()
      ].join('|');
      base = `${token.baseSlug}--${hashString(context).slice(0, 6)}`;
    }

    const id = allocateId(base, used, reserved, Boolean(explicit));
    drafts.push({ token, block, id });
  }

  return drafts;
}

function buildHeadings(drafts: HeadingDraft[]): HeadingRecord[] {
  const stack: Array<{
    level: number;
    number: number[];
    title: string;
    childCount: number;
  }> = [];
  let rootNumber = 0;

  const headings = drafts.map(({ token, block, id }) => {
    while (stack.length > 0 && stack[stack.length - 1].level >= token.level) {
      stack.pop();
    }

    let numberParts: number[];
    if (stack.length === 0) {
      rootNumber += 1;
      numberParts = [rootNumber];
    } else {
      const parent = stack[stack.length - 1];
      parent.childCount += 1;
      numberParts = [...parent.number, parent.childCount];
    }

    const path = stack.map((entry) => entry.title);
    const number = numberParts.join('.');
    const empty = isEmptySection(block.body);
    const aliases: string[] = [];

    if (token.explicitId && token.explicitId !== id) {
      aliases.push(token.explicitId);
    }
    if (token.legacyId && token.legacyId !== id) {
      aliases.push(token.legacyId);
    }

    stack.push({
      level: token.level,
      number: numberParts,
      title: token.title,
      childCount: 0
    });

    return {
      id,
      level: token.level,
      title: token.title,
      plainTitle: token.plainTitle,
      number,
      numberParts,
      path,
      empty,
      line: block.startLine + token.headingLine,
      startLine: block.startLine,
      endLine: block.endLine,
      blockIndex: block.index,
      explicitId: token.explicitId,
      legacyId: token.legacyId,
      aliases,
      accessibleName: `目录项 ${number}：${token.title}${empty ? '，空章节' : ''}`,
      tocLabel: `${number} ${token.title}`
    };
  });

  const parentIndexes = new Array<number | null>(headings.length).fill(null);
  const parentStack: number[] = [];
  headings.forEach((heading, index) => {
    while (
      parentStack.length > 0 &&
      headings[parentStack[parentStack.length - 1]].level >= heading.level
    ) {
      parentStack.pop();
    }
    parentIndexes[index] = parentStack[parentStack.length - 1] ?? null;
    parentStack.push(index);
  });

  const subtreeHasContent = headings.map((heading) => !heading.empty);
  for (let index = headings.length - 1; index >= 0; index -= 1) {
    const parentIndex = parentIndexes[index];
    if (parentIndex !== null && subtreeHasContent[index]) {
      subtreeHasContent[parentIndex] = true;
    }
  }

  headings.forEach((heading, index) => {
    heading.empty = !subtreeHasContent[index];
    heading.accessibleName = `目录项 ${heading.number}：${heading.title}${heading.empty ? '，空章节' : ''}`;
  });

  return headings;
}

function buildLookups(headings: HeadingRecord[]): {
  byId: Record<string, HeadingRecord>;
  byAlias: Record<string, HeadingRecord>;
  byTitle: Map<string, HeadingRecord[]>;
} {
  const byId = Object.create(null) as Record<string, HeadingRecord>;
  const byAlias = Object.create(null) as Record<string, HeadingRecord>;
  const byTitle = new Map<string, HeadingRecord[]>();

  for (const heading of headings) {
    byId[heading.id] = heading;
    const titleKey = normalizeLookup(heading.plainTitle);
    const matches = byTitle.get(titleKey) ?? [];
    matches.push(heading);
    byTitle.set(titleKey, matches);
  }

  for (const heading of headings) {
    for (const alias of heading.aliases) {
      if (alias && !byId[alias] && !byAlias[alias]) {
        byAlias[alias] = heading;
      }
    }
  }

  return { byId, byAlias, byTitle };
}

function resolveHeading(
  targetValue: string,
  byId: Record<string, HeadingRecord>,
  byAlias: Record<string, HeadingRecord>,
  byTitle: Map<string, HeadingRecord[]>
): HeadingRecord | undefined {
  const target = safeDecode(targetValue.trim().replace(/^#/, ''));

  if (byId[target]) {
    return byId[target];
  }
  if (byAlias[target]) {
    return byAlias[target];
  }

  const titleMatches = byTitle.get(normalizeLookup(target));
  return titleMatches?.[0];
}

function buildReferences(
  blocks: DocumentBlock[],
  headings: HeadingRecord[],
  byId: Record<string, HeadingRecord>,
  byAlias: Record<string, HeadingRecord>,
  byTitle: Map<string, HeadingRecord[]>
): ReferenceRecord[] {
  const headingByBlock = new Map<number, HeadingRecord>();
  for (const heading of headings) {
    headingByBlock.set(heading.blockIndex, heading);
  }

  const references: ReferenceRecord[] = [];

  for (const block of blocks) {
    const source = headingByBlock.get(block.index);

    block.references.forEach((reference, referenceIndex) => {
      const target = resolveHeading(reference.target, byId, byAlias, byTitle);
      const label = reference.label || (
        target ? `${target.number} ${target.title}` : reference.target
      );
      const accessibleName = target
        ? `跳转到 ${target.number} ${target.title}${target.empty ? '，空章节' : ''}`
        : `无法解析的引用：${reference.target}`;

      references.push({
        id: `ref:${source?.id ?? 'preamble'}:${block.index}:${referenceIndex}`,
        blockIndex: block.index,
        sourceHeadingId: source?.id,
        kind: reference.kind,
        raw: reference.raw,
        label,
        target: reference.target,
        resolvedId: target?.id,
        accessibleName,
        valid: Boolean(target)
      });
    });
  }

  return references;
}

function buildChapters(
  blocks: DocumentBlock[],
  headings: HeadingRecord[],
  minLevel: number
): Chapter[] {
  const chapterHeadings = headings.filter(
    (heading) => heading.level === minLevel
  );

  return chapterHeadings.map((heading, index) => {
    const next = chapterHeadings[index + 1];
    const blockEnd = next?.blockIndex ?? blocks.length;
    const chapterBlocks = blocks.slice(heading.blockIndex, blockEnd);

    return {
      id: heading.id,
      heading,
      blockStart: heading.blockIndex,
      blockEnd,
      raw: chapterBlocks.map((block) => block.raw).join('\n'),
      title: heading.title,
      number: heading.number,
      empty: heading.empty
    };
  });
}

function countChangedSections(
  previous: DocumentIndex | undefined,
  blocks: DocumentBlock[]
): number {
  const currentSections = blocks.filter((block) => block.kind === 'section');
  if (!previous) {
    return currentSections.length;
  }

  const previousSections = previous.blocks.filter(
    (block) => block.kind === 'section'
  );
  const count = Math.max(currentSections.length, previousSections.length);
  let changed = 0;

  for (let index = 0; index < count; index += 1) {
    if (
      currentSections[index]?.hash !== previousSections[index]?.hash ||
      currentSections[index]?.heading?.title !==
        previousSections[index]?.heading?.title
    ) {
      changed += 1;
    }
  }

  return changed;
}

export function createDocumentIndex({ text, previous }: IndexInput): DocumentIndex {
  const startedAt = performance.now();
  const cache = previous
    ? new Map(templateCache.get(previous) ?? [])
    : new Map<string, ParsedBlockTemplate>();
  const segments = splitSegments(text);
  const { blocks, parsedSections, reusedSections } = buildBlocks(
    segments,
    cache
  );
  const sectionBlocks = blocks.filter(
    (block): block is DocumentBlock & { heading: HeadingToken } =>
      block.kind === 'section' && Boolean(block.heading)
  );
  const drafts = assignIds(sectionBlocks);
  const minLevel = drafts.length
    ? Math.min(...drafts.map((draft) => draft.token.level))
    : 1;
  const headings = buildHeadings(drafts);
  const { byId, byAlias, byTitle } = buildLookups(headings);
  const references = buildReferences(blocks, headings, byId, byAlias, byTitle);
  const chapters = buildChapters(blocks, headings, minLevel);
  const changedSections = countChangedSections(previous, blocks);

  const index: DocumentIndex = {
    text,
    blocks,
    headings,
    chapters,
    toc: headings.map((heading) => ({
      id: heading.id,
      level: heading.level,
      depth: heading.level - minLevel,
      number: heading.number,
      title: heading.title,
      empty: heading.empty,
      accessibleName: heading.accessibleName
    })),
    references,
    byId,
    byAlias,
    chapterIds: chapters.map((chapter) => chapter.id),
    minLevel: minLevel as DocumentIndex['minLevel'],
    metrics: {
      parsedSections,
      reusedSections,
      totalSections: sectionBlocks.length,
      changedSections,
      characterCount: text.length,
      headingCount: headings.length,
      referenceCount: references.length,
      elapsedMs: performance.now() - startedAt
    }
  };

  templateCache.set(index, cache);
  return index;
}

export function indexDocument(text: string): DocumentIndex {
  return createDocumentIndex({ text });
}

export function findHeadingForTarget(
  index: DocumentIndex,
  targetValue: string
): HeadingRecord | undefined {
  const target = safeDecode(targetValue.trim().replace(/^#/, ''));
  if (index.byId[target]) {
    return index.byId[target];
  }
  if (index.byAlias[target]) {
    return index.byAlias[target];
  }

  const normalized = normalizeLookup(target);
  return index.headings.find(
    (heading) => normalizeLookup(heading.plainTitle) === normalized
  );
}

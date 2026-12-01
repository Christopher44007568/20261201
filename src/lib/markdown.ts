import { contentKey } from './hash';
import type {
  HeadingLevel,
  HeadingToken,
  ParsedBlockTemplate,
  RawReference
} from './types';

const ATX_HEADING = /^\s{0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const SETEXT_UNDERLINE = /^\s{0,3}(=+|-+)\s*$/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const ANCHOR_ONLY =
  /^\s*<a\s+[^>]*(?:id|name)\s*=\s*["']([^"']+)["'][^>]*>\s*<\/a>\s*$/i;
const EXPLICIT_ID = /\s*\{#([A-Za-z0-9_:.-]+)\}\s*$/;
const INLINE_ANCHOR =
  /<a\s+[^>]*(?:id|name)\s*=\s*["']([^"']+)["'][^>]*>\s*<\/a>/i;

function asLevel(value: number): HeadingLevel {
  return Math.max(1, Math.min(6, value)) as HeadingLevel;
}

export function stripInlineMarkup(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, '$2 ?? $1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugifyHeading(value: string): string {
  const slug = stripInlineMarkup(value)
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim()
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'section';
}

function parseAtxHeading(line: string): { level: HeadingLevel; title: string } | null {
  const match = ATX_HEADING.exec(line);

  if (!match) {
    return null;
  }

  return {
    level: asLevel(match[1].length),
    title: (match[2] ?? '').replace(/\s+#+\s*$/, '').trim()
  };
}

function makeHeadingToken(
  rawTitle: string,
  level: HeadingLevel,
  headingLine: number,
  headingEndLine: number,
  legacyId?: string
): HeadingToken {
  const explicitMatch = EXPLICIT_ID.exec(rawTitle);
  const inlineAnchorMatch = INLINE_ANCHOR.exec(rawTitle);
  const explicitId = explicitMatch?.[1] ?? inlineAnchorMatch?.[1];
  const title = stripInlineMarkup(
    rawTitle
      .replace(EXPLICIT_ID, '')
      .replace(INLINE_ANCHOR, ' ')
  );

  return {
    level,
    title: title || '未命名章节',
    plainTitle: title || '未命名章节',
    baseSlug: slugifyHeading(title),
    explicitId,
    legacyId,
    headingLine,
    headingEndLine
  };
}

export interface ScannedHeading {
  startLine: number;
  token: HeadingToken;
}

export function scanHeadings(lines: string[]): ScannedHeading[] {
  const headings: ScannedHeading[] = [];
  let activeFence: { char: string; length: number } | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = FENCE.exec(line);

    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!activeFence) {
        activeFence = { char: marker[0], length: marker.length };
      } else if (
        marker[0] === activeFence.char &&
        marker.length >= activeFence.length
      ) {
        activeFence = null;
      }
      continue;
    }

    if (activeFence) {
      continue;
    }

    const atx = parseAtxHeading(line);
    if (atx) {
      const anchorMatch = index > 0 ? ANCHOR_ONLY.exec(lines[index - 1]) : null;
      const token = makeHeadingToken(
        atx.title,
        atx.level,
        index,
        index,
        anchorMatch?.[1]
      );
      headings.push({ startLine: anchorMatch ? index - 1 : index, token });
      continue;
    }

    if (
      line.trim() &&
      index + 1 < lines.length &&
      SETEXT_UNDERLINE.test(lines[index + 1]) &&
      !/^\s*(?:[-+*]|\d+[.)])\s+/.test(line)
    ) {
      const underline = SETEXT_UNDERLINE.exec(lines[index + 1])?.[1] ?? '=';
      const level = asLevel(underline[0] === '=' ? 1 : 2);
      const anchorMatch = index > 0 ? ANCHOR_ONLY.exec(lines[index - 1]) : null;
      const token = makeHeadingToken(
        line.trim(),
        level,
        index,
        index + 1,
        anchorMatch?.[1]
      );
      headings.push({ startLine: anchorMatch ? index - 1 : index, token });
      index += 1;
    }
  }

  return headings;
}

function maskInlineCode(line: string): string {
  return line.replace(/`[^`]*`/g, (match) => ' '.repeat(match.length));
}

export function parseReferences(body: string): RawReference[] {
  const references: RawReference[] = [];
  const lines = body.split('\n');
  let offset = 0;
  let activeFence: string | null = null;

  for (const line of lines) {
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      activeFence = activeFence ? null : fenceMatch[1][0];
      offset += line.length + 1;
      continue;
    }

    if (!activeFence) {
      const masked = maskInlineCode(line);
      const markdownLink =
        /(!?)\[([^\]]+)\]\(\s*(#[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
      const wikiLink = /\[\[([^\]\n]+)\]\]/g;

      for (const match of masked.matchAll(markdownLink)) {
        if (match[1] === '!') {
          continue;
        }
        const target = match[3].slice(1);
        references.push({
          kind: 'markdown',
          raw: line.slice(match.index, match.index + match[0].length),
          label: stripInlineMarkup(match[2]),
          target,
          offset: offset + match.index
        });
      }

      for (const match of masked.matchAll(wikiLink)) {
        const [targetPart, labelPart] = match[1].split('|', 2);
        const target = targetPart.trim().replace(/^#/, '');
        references.push({
          kind: 'wiki',
          raw: line.slice(match.index, match.index + match[0].length),
          label: labelPart ? stripInlineMarkup(labelPart) : '',
          target,
          offset: offset + match.index
        });
      }
    }

    offset += line.length + 1;
  }

  return references.sort((left, right) => left.offset - right.offset);
}

export function parseBlockTemplate(
  raw: string,
  kind: 'preamble' | 'section'
): ParsedBlockTemplate {
  const hash = contentKey(raw);
  const lines = raw.split('\n');
  const scanned = kind === 'section' ? scanHeadings(lines)[0] : undefined;
  const heading = scanned?.token;
  const bodyOffset = heading ? heading.headingEndLine + 1 : 0;
  const body = lines.slice(bodyOffset).join('\n');

  return {
    hash,
    raw,
    kind,
    heading,
    body,
    bodyOffset,
    references: parseReferences(body),
    hasTocDirective: /\{\{\s*toc\s*\}\}/i.test(body)
  };
}

export function isAnchorOnlyLine(line: string): boolean {
  return ANCHOR_ONLY.test(line);
}

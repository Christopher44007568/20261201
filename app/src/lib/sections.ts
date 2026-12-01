import type { Section } from './types';

const SECTION_RE =
  /^[ \t　]*(第[0-9０-９一二三四五六七八九十百]+[条章节款项])([^\n]{0,40})$/gm;

export function parseSections(text: string): Section[] {
  const matches = [...text.matchAll(SECTION_RE)];
  if (matches.length === 0) {
    return [
      {
        index: 0,
        heading: '全文',
        content: text,
        start: 0,
        end: text.length
      }
    ];
  }

  const sections: Section[] = [];

  const preamble = text.slice(0, matches[0].index ?? 0);
  if (preamble.trim().length > 0) {
    sections.push({
      index: 0,
      heading: '前言',
      content: preamble,
      start: 0,
      end: preamble.length
    });
  }

  matches.forEach((match, i) => {
    const start = match.index ?? 0;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
    const heading = `${match[1]} ${match[2] ?? ''}`.trim();
    sections.push({
      index: sections.length,
      heading,
      content: text.slice(start, end),
      start,
      end
    });
  });

  return sections;
}

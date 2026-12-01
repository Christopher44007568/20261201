import { findHeadingForTarget } from './indexer';
import { stripInlineMarkup } from './markdown';
import type { DocumentBlock, DocumentIndex, HeadingRecord } from './types';

const ANCHOR_ONLY =
  /^\s*<a\s+[^>]*(?:id|name)\s*=\s*["']([^"']+)["'][^>]*>\s*<\/a>\s*$/i;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function targetLabel(target: HeadingRecord): string {
  return `跳转到 ${target.number} ${target.title}${target.empty ? '，空章节' : ''}`;
}

function renderLink(
  index: DocumentIndex,
  targetValue: string,
  visibleLabel: string
): string {
  const target = findHeadingForTarget(index, targetValue);
  const label = escapeHtml(visibleLabel || target?.tocLabel || targetValue);

  if (!target) {
    return `<span class="broken-link" role="link" aria-disabled="true" title="无法解析的引用：${escapeAttribute(targetValue)}">${label} <span aria-hidden="true">?</span></span>`;
  }

  return `<a class="doc-link" href="#${encodeURIComponent(target.id)}" data-target-anchor="${escapeAttribute(target.id)}" aria-label="${escapeAttribute(targetLabel(target))}">${label}<span class="link-mark" aria-hidden="true">↗</span></a>`;
}

function renderInline(value: string, index: DocumentIndex): string {
  const codeTokens: string[] = [];
  let safe = escapeHtml(value).replace(/`([^`]+)`/g, (_match, code: string) => {
    const token = `\u0000CODE${codeTokens.length}\u0000`;
    codeTokens.push(`<code>${code}</code>`);
    return token;
  });

  safe = safe.replace(/\[\[([^\]\n]+)\]\]/g, (_match, body: string) => {
    const [targetPart, labelPart] = body.split('|', 2);
    const target = targetPart.trim().replace(/^#/, '');
    const label = labelPart?.trim() ?? '';
    return renderLink(index, target, label);
  });

  safe = safe.replace(
    /\[([^\]]+)\]\(\s*#([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\s*\)/g,
    (_match, label: string, target: string) =>
      renderLink(index, safeDecode(target), label)
  );

  safe = safe
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_]+)_/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');

  return safe.replace(/\u0000CODE(\d+)\u0000/g, (_match, id: string) => {
    return codeTokens[Number(id)];
  });
}

function renderInlineToc(index: DocumentIndex): string {
  if (index.toc.length === 0) {
    return '<p class="toc-empty">当前文档还没有标题。</p>';
  }

  const items = index.toc
    .map(
      (item) =>
        `<li style="--depth:${item.depth}"><a href="#${encodeURIComponent(item.id)}" data-target-anchor="${escapeAttribute(item.id)}" aria-label="${escapeAttribute(item.accessibleName)}"><span class="inline-toc-number">${escapeHtml(item.number)}</span><span>${escapeHtml(item.title)}</span>${item.empty ? '<span class="empty-mark">空</span>' : ''}</a></li>`
    )
    .join('');

  return `<nav class="inline-toc" aria-label="本文目录"><p class="inline-toc-title">本文目录</p><ol>${items}</ol></nav>`;
}

function flushParagraph(lines: string[], index: DocumentIndex): string {
  if (lines.length === 0) {
    return '';
  }
  return `<p>${lines.map((line) => renderInline(line, index)).join('<br>')}</p>`;
}

export function renderBlockBody(
  block: DocumentBlock,
  index: DocumentIndex
): string {
  const lines = block.body.split('\n');
  const output: string[] = [];
  let paragraph: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let inCode = false;
  let codeLines: string[] = [];

  const closeParagraph = () => {
    const html = flushParagraph(paragraph, index);
    if (html) {
      output.push(html);
    }
    paragraph = [];
  };

  const closeList = () => {
    if (listType) {
      output.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const line of lines) {
    const fence = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (inCode) {
        output.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        closeParagraph();
        closeList();
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (/^\s*\{\{\s*toc\s*\}\}\s*$/i.test(line)) {
      closeParagraph();
      closeList();
      output.push(renderInlineToc(index));
      continue;
    }

    const anchor = ANCHOR_ONLY.exec(line);
    if (anchor) {
      closeParagraph();
      closeList();
      if (!index.byId[anchor[1]]) {
        output.push(
          `<span class="legacy-anchor" id="${escapeAttribute(anchor[1])}" aria-hidden="true"></span>`
        );
      }
      continue;
    }

    if (!line.trim()) {
      closeParagraph();
      closeList();
      continue;
    }

    if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
      closeParagraph();
      closeList();
      output.push('<hr>');
      continue;
    }

    const unordered = /^\s*[-+*]\s+(.+)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (unordered || ordered) {
      closeParagraph();
      const nextType = unordered ? 'ul' : 'ol';
      if (listType !== nextType) {
        closeList();
        listType = nextType;
        output.push(`<${nextType}>`);
      }
      output.push(`<li>${renderInline((unordered ?? ordered)?.[1] ?? '', index)}</li>`);
      continue;
    }

    closeList();
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      closeParagraph();
      output.push(
        `<blockquote>${renderInline(quote[1], index)}</blockquote>`
      );
      continue;
    }

    paragraph.push(line);
  }

  if (codeLines.length > 0) {
    output.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  closeParagraph();
  closeList();

  return output.join('\n');
}

export function referenceLabel(referenceRaw: string, index: DocumentIndex): string {
  const wiki = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(referenceRaw);
  if (wiki) {
    const label = wiki[2] ? stripInlineMarkup(wiki[2]) : '';
    const target = findHeadingForTarget(index, wiki[1].replace(/^#/, ''));
    return label || target?.tocLabel || wiki[1];
  }

  const markdown = /\[([^\]]+)\]\(#([^)]+)\)/.exec(referenceRaw);
  return markdown ? stripInlineMarkup(markdown[1]) : referenceRaw;
}

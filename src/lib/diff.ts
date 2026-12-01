import type { Block, ChangeItem, DocVersion, Section } from '../data/types.js';

/** 触发高风险的关键词（法律/责任/隐私类条款） */
const HIGH_RISK_KEYWORDS = [
  '责任',
  '管辖',
  '仲裁',
  '许可',
  '个人信息',
  '赔偿',
  '删除',
  '注销',
  '免责'
];

function sameBlock(a: Block, b: Block): boolean {
  return (
    a.text === b.text &&
    JSON.stringify(a.footnoteIds ?? []) === JSON.stringify(b.footnoteIds ?? []) &&
    JSON.stringify(a.linkIds ?? []) === JSON.stringify(b.linkIds ?? [])
  );
}

function isHighRisk(text: string, kind: ChangeItem['kind']): boolean {
  if (kind === 'removed') return true; // 删除条款一律高风险
  return HIGH_RISK_KEYWORDS.some((k) => text.includes(k));
}

function short(text: string, max = 24): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * 对比上一版本与当前版本，生成变更清单。
 * 变更锚点：新增/修改定位到当前版本的对应块；删除定位到当前版本中同节的第一个块。
 */
export function diffVersions(prev: DocVersion, next: DocVersion): ChangeItem[] {
  const changes: ChangeItem[] = [];
  const nextSections = new Map(next.sections.map((s) => [s.id, s]));
  let seq = 0;
  const nextId = () => `chg-${++seq}`;

  const anchorOf = (section: Section | undefined, blockId?: string): string =>
    blockId ?? section?.blocks[0]?.id ?? '';

  for (const nextSection of next.sections) {
    const prevSection = prev.sections.find((s) => s.id === nextSection.id);
    if (!prevSection) {
      changes.push({
        id: nextId(),
        kind: 'added',
        risk: 'low',
        anchorBlockId: anchorOf(nextSection),
        sectionTitle: nextSection.title,
        summary: `新增章节「${nextSection.title}」`,
        detail: `整节为新增内容，共 ${nextSection.blocks.length} 个段落。`
      });
      continue;
    }
    const prevBlocks = new Map(prevSection.blocks.map((b) => [b.id, b]));
    for (const block of nextSection.blocks) {
      const old = prevBlocks.get(block.id);
      if (!old) {
        changes.push({
          id: nextId(),
          kind: 'added',
          risk: isHighRisk(block.text, 'added') ? 'high' : 'low',
          anchorBlockId: block.id,
          sectionTitle: nextSection.title,
          summary: `新增段落：${short(block.text)}`,
          detail: block.text
        });
      } else if (!sameBlock(old, block)) {
        changes.push({
          id: nextId(),
          kind: 'modified',
          risk: isHighRisk(block.text, 'modified') ? 'high' : 'low',
          anchorBlockId: block.id,
          sectionTitle: nextSection.title,
          summary: `修改段落：${short(block.text)}`,
          detail: `原文：${old.text}\n新文：${block.text}`
        });
      }
    }
  }

  // 删除的块与删除的整节
  for (const prevSection of prev.sections) {
    const nextSection = nextSections.get(prevSection.id);
    if (!nextSection) {
      changes.push({
        id: nextId(),
        kind: 'removed',
        risk: 'high',
        anchorBlockId: '',
        sectionTitle: prevSection.title,
        summary: `删除章节「${prevSection.title}」`,
        detail: `上一版本中的整节内容已移除。`
      });
      continue;
    }
    const nextBlocks = new Set(nextSection.blocks.map((b) => b.id));
    for (const block of prevSection.blocks) {
      if (!nextBlocks.has(block.id)) {
        changes.push({
          id: nextId(),
          kind: 'removed',
          risk: 'high',
          anchorBlockId: anchorOf(nextSection),
          sectionTitle: nextSection.title,
          summary: `删除段落：${short(block.text)}`,
          detail: `原文：${block.text}`
        });
      }
    }
  }

  // 脚注与链接的变化
  const prevFootnotes = new Map(prev.footnotes.map((f) => [f.id, f]));
  for (const fn of next.footnotes) {
    const old = prevFootnotes.get(fn.id);
    if (!old) {
      changes.push({
        id: nextId(),
        kind: 'added',
        risk: 'low',
        anchorBlockId: findFootnoteAnchor(next, fn.id),
        sectionTitle: '脚注',
        summary: `新增脚注：${short(fn.text)}`,
        detail: fn.text
      });
    }
  }
  const prevLinks = new Map(prev.links.map((l) => [l.id, l]));
  for (const link of next.links) {
    const old = prevLinks.get(link.id);
    if (old && (old.url !== link.url || old.label !== link.label)) {
      changes.push({
        id: nextId(),
        kind: 'modified',
        risk: 'high',
        anchorBlockId: findLinkAnchor(next, link.id),
        sectionTitle: '链接',
        summary: `链接目标变更：${link.label}`,
        detail: `原地址：${old.url}\n新地址：${link.url}`
      });
    }
  }

  return changes;
}

function findFootnoteAnchor(doc: DocVersion, footnoteId: string): string {
  for (const s of doc.sections) {
    for (const b of s.blocks) {
      if (b.footnoteIds?.includes(footnoteId)) return b.id;
    }
  }
  return '';
}

function findLinkAnchor(doc: DocVersion, linkId: string): string {
  for (const s of doc.sections) {
    for (const b of s.blocks) {
      if (b.linkIds?.includes(linkId)) return b.id;
    }
  }
  return '';
}

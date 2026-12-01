import { AliasGraph } from './aliasGraph';
import { detectLang, normalize, tokenize } from './normalize';
import type { Candidate, HeaderField, TargetField, Vocab } from './types';

export const AUTO_THRESHOLD = 0.75;
export const AMBIGUITY_GAP = 0.05;

/** 从原始文本中提取单位;返回 { canonical, unit }(unit 为实际写法) */
export function extractUnit(
  raw: string,
  vocab: Vocab,
): { canonical: string; unit: string } | null {
  const text = raw.toLowerCase();
  for (const [canonical, aliases] of Object.entries(vocab.units)) {
    if (text.includes(canonical.toLowerCase())) return { canonical, unit: canonical };
    for (const alias of Object.keys(aliases)) {
      if (text.includes(alias.toLowerCase())) return { canonical, unit: alias };
    }
  }
  return null;
}

function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  let inter = 0;
  for (const t of new Set(a)) if (setB.has(t)) inter++;
  return inter / new Set([...a, ...b]).size;
}

/**
 * 为 (header, target) 生成候选评分;不相关返回 null。
 * 评分来源均可解释:完全匹配 / 别名传递 / 缩略词 / 词表同义 / 词元重叠。
 */
export function scoreCandidate(
  header: HeaderField,
  target: TargetField,
  graph: AliasGraph,
  vocab: Vocab,
): Candidate | null {
  const leaf = header.path[header.path.length - 1] ?? '';
  const fullPath = header.path.join(' ');
  const reasons: string[] = [];
  let best = 0;

  const consider = (score: number, reason: string) => {
    if (score > best) best = score;
    reasons.push(reason);
  };

  const targetName = normalize(target.name);
  const leafNorm = normalize(leaf);
  const pathNorm = normalize(fullPath);

  if (leafNorm && leafNorm === targetName) {
    const lang = detectLang(leaf);
    const label = lang === 'zh' ? '中文' : lang === 'en' ? '英文' : '混合';
    consider(1.0, `名称完全匹配(${label}表头,已归一化全半角/大小写)`);
  }

  for (const alias of [target.name, ...target.aliases]) {
    const aliasNorm = normalize(alias);
    if (!aliasNorm) continue;
    const pairs: Array<[string, string]> = [
      ['末级表头', leafNorm],
      ['完整路径', pathNorm],
    ];
    for (const [label, norm] of pairs) {
      if (!norm) continue;
      const p = graph.path(norm, aliasNorm);
      if (p) {
        const dist = p.via.length + 1;
        if (dist === 1) {
          consider(0.95, `${label}与「${alias}」直接别名匹配`);
        } else {
          const chain = [norm, ...p.via, aliasNorm].join(' -> ');
          consider(Math.max(0.6, 0.95 - 0.08 * (dist - 1)), `别名传递(${dist - 1} 步): ${chain}`);
        }
      } else if (
        aliasNorm.length >= 2 &&
        norm.length >= 2 &&
        norm !== aliasNorm &&
        (norm.includes(aliasNorm) || aliasNorm.includes(norm))
      ) {
        consider(0.8, `${label}「${norm}」与「${aliasNorm}」互为包含(子串匹配)`);
      }
    }
  }

  const headerTokens = tokenize(fullPath).map((t) => vocab.abbreviations[t] ?? t);
  const targetTokens = tokenize([target.name, ...target.aliases].join(' ')).map(
    (t) => vocab.abbreviations[t] ?? t,
  );
  const expandedOverlap = jaccard(headerTokens, targetTokens);
  if (expandedOverlap >= 0.99 && best < 0.9) {
    consider(0.88, '缩略词展开后词元完全一致(如 qty -> quantity)');
  } else if (expandedOverlap >= 0.5) {
    consider(0.55 + 0.3 * expandedOverlap, `词元重叠度 ${(expandedOverlap * 100).toFixed(0)}%(缩略词已展开)`);
  }

  if (best === 0) return null;
  return { headerId: header.id, score: Math.round(best * 1000) / 1000, reasons };
}

/** 为单个目标字段生成全部候选(按分数降序) */
export function candidatesFor(
  target: TargetField,
  headers: HeaderField[],
  graph: AliasGraph,
  vocab: Vocab,
): Candidate[] {
  const out: Candidate[] = [];
  for (const h of headers) {
    const c = scoreCandidate(h, target, graph, vocab);
    if (c && c.score >= 0.5) out.push(c);
  }
  out.sort((a, b) => b.score - a.score || a.headerId.localeCompare(b.headerId));
  return out;
}

/** 目标字段单位与表头单位是否冲突;返回换算建议 */
export function unitMismatch(
  header: HeaderField,
  target: TargetField,
  vocab: Vocab,
): { headerUnit: string; targetUnit: string } | null {
  if (!target.unit) return null;
  const headerUnit = extractUnit(header.path.join(' '), vocab);
  if (!headerUnit) return null;
  const targetInfo = extractUnit(target.unit, vocab);
  const targetUnit = targetInfo?.unit ?? target.unit;
  if (targetInfo && headerUnit.canonical !== targetInfo.canonical) {
    return { headerUnit: headerUnit.unit, targetUnit };
  }
  if (headerUnit.unit.toLowerCase() !== targetUnit.toLowerCase()) {
    return { headerUnit: headerUnit.unit, targetUnit };
  }
  return null;
}

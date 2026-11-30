import { matchClauses, parseClauses, sameContent, type Clause } from './clauses';
import { alignSentences, hunksFromAlignment, normalize, type Hunk } from './text';

export type SideId = 'A' | 'B';

export type SideStatus = 'same' | 'modified' | 'deleted' | 'added';

export interface SideContent {
  status: SideStatus;
  /** 该侧在此段的文本（deleted 时为空串） */
  text: string;
}

export interface Segment {
  id: string;
  /** 基线原文（纯新增段为 null） */
  base: string | null;
  a: SideContent;
  b: SideContent;
}

export interface ClauseRow {
  key: string;
  /** 展示用标签，如“第3条 / 修改稿A第5条” */
  label: string;
  baseClause: Clause | null;
  aClause: Clause | null;
  bClause: Clause | null;
  segments: Segment[];
  /** 合并输出顺序 */
  order: number;
}

export interface ThreeWayModel {
  rows: ClauseRow[];
  segments: Segment[];
}

const SAME: SideContent = { status: 'same', text: '' };

function sideFromHunks(hunks: Hunk[], pos: number): SideContent | null {
  const h = hunks.find((k) => pos >= k.baseStart && pos < k.baseEnd);
  if (h) {
    return h.sideItems.length === 0
      ? { status: 'deleted', text: '' }
      : { status: 'modified', text: h.sideItems.join('') };
  }
  return null;
}

function insertionsAt(hunks: Hunk[], pos: number): Hunk[] {
  return hunks.filter((k) => k.baseStart === k.baseEnd && k.baseStart === pos);
}

/** 基线条款存在时，生成句子级三方差异段 */
function buildSegments(
  rowKey: string,
  baseSentences: string[],
  aSentences: string[] | null,
  bSentences: string[] | null,
): Segment[] {
  const aHunks = aSentences
    ? hunksFromAlignment(baseSentences, aSentences, alignSentences(baseSentences, aSentences))
    : [{ baseStart: 0, baseEnd: baseSentences.length, sideItems: [] }];
  const bHunks = bSentences
    ? hunksFromAlignment(baseSentences, bSentences, alignSentences(baseSentences, bSentences))
    : [{ baseStart: 0, baseEnd: baseSentences.length, sideItems: [] }];

  const segments: Segment[] = [];
  let seq = 0;
  const push = (base: string | null, a: SideContent, b: SideContent) => {
    segments.push({ id: `${rowKey}#${seq++}`, base, a, b });
  };

  for (let pos = 0; pos <= baseSentences.length; pos++) {
    for (const h of insertionsAt(aHunks, pos)) {
      const bIns = insertionsAt(bHunks, pos).find(
        (x) => x.sideItems.map(normalize).join('') === h.sideItems.map(normalize).join(''),
      );
      const text = h.sideItems.join('');
      if (bIns) {
        push(null, { status: 'added', text }, { status: 'added', text: bIns.sideItems.join('') });
        bHunks.splice(bHunks.indexOf(bIns), 1);
      } else {
        push(null, { status: 'added', text }, SAME);
      }
    }
    for (const h of insertionsAt(bHunks, pos)) {
      push(null, SAME, { status: 'added', text: h.sideItems.join('') });
    }
    if (pos === baseSentences.length) break;

    const aSide = sideFromHunks(aHunks, pos);
    const bSide = sideFromHunks(bHunks, pos);
    const baseText = baseSentences[pos];
    push(
      baseText,
      aSide ?? { status: 'same', text: baseText },
      bSide ?? { status: 'same', text: baseText },
    );
  }
  return segments;
}

function clauseLabel(index: number, heading: string): string {
  const h = heading.length > 24 ? heading.slice(0, 24) + '…' : heading;
  return h || `前言/段落 ${index + 1}`;
}

/** 构建三方模型：条款按内容匹配（与顺序无关），条款内按句子对齐 */
export function buildThreeWay(baseText: string, aText: string, bText: string): ThreeWayModel {
  const baseClauses = parseClauses(baseText);
  const aClauses = parseClauses(aText);
  const bClauses = parseClauses(bText);
  const matchA = matchClauses(baseClauses, aClauses);
  const matchB = matchClauses(baseClauses, bClauses);

  const rows: ClauseRow[] = [];
  const aByBase = new Map(matchA.filter((m) => m.baseIndex >= 0).map((m) => [m.baseIndex, m.sideIndex]));
  const bByBase = new Map(matchB.filter((m) => m.baseIndex >= 0).map((m) => [m.baseIndex, m.sideIndex]));

  baseClauses.forEach((bc, bi) => {
    const ac = aByBase.has(bi) ? aClauses[aByBase.get(bi)!] : null;
    const bcl = bByBase.has(bi) ? bClauses[bByBase.get(bi)!] : null;
    const key = `base-${bi}`;
    rows.push({
      key,
      label: clauseLabel(bi, bc.heading),
      baseClause: bc,
      aClause: ac,
      bClause: bcl,
      segments: buildSegments(key, bc.sentences, ac?.sentences ?? null, bcl?.sentences ?? null),
      order: bi * 2,
    });
  });

  // 新增条款：A/B 中未匹配到基线的条款，先尝试互相对应，再锚定到前一基线条款之后
  const addedA = matchA.filter((m) => m.baseIndex < 0).map((m) => m.sideIndex);
  const addedB = matchB.filter((m) => m.baseIndex < 0).map((m) => m.sideIndex);
  const usedB = new Set<number>();
  const anchorOf = (matches: typeof matchA, sideIdx: number): number => {
    const prevMatched = matches
      .filter((m) => m.baseIndex >= 0 && m.sideIndex >= 0 && m.sideIndex < sideIdx)
      .sort((x, y) => y.sideIndex - x.sideIndex)[0];
    return prevMatched ? prevMatched.baseIndex * 2 + 1 : -1;
  };

  const pushAddedRow = (ac: Clause | null, bcl: Clause | null, anchor: number, tag: string) => {
    const src = (ac ?? bcl)!;
    const key = `added-${tag}`;
    rows.push({
      key,
      label: `新增：${clauseLabel(src.index, src.heading)}`,
      baseClause: null,
      aClause: ac,
      bClause: bcl,
      segments: [
        {
          id: `${key}#0`,
          base: null,
          a: ac ? { status: 'added', text: ac.sentences.join('') } : SAME,
          b: bcl ? { status: 'added', text: bcl.sentences.join('') } : SAME,
        },
      ],
      order: anchor + 0.5,
    });
  };

  for (const ai of addedA) {
    const partner = addedB.find((bi) => !usedB.has(bi) && sameContent(aClauses[ai], bClauses[bi]));
    if (partner !== undefined) {
      usedB.add(partner);
      pushAddedRow(aClauses[ai], bClauses[partner], anchorOf(matchA, ai), `A${ai}-B${partner}`);
    } else {
      pushAddedRow(aClauses[ai], null, anchorOf(matchA, ai), `A${ai}`);
    }
  }
  for (const bi of addedB) {
    if (usedB.has(bi)) continue;
    pushAddedRow(null, bClauses[bi], anchorOf(matchB, bi), `B${bi}`);
  }

  rows.sort((x, y) => x.order - y.order);
  return { rows, segments: rows.flatMap((r) => r.segments) };
}

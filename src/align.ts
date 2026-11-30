/** 句级对齐引擎：LCS 对齐 + 移动检测 + 差异分类。 */
import type { AlignRow, Transcript, Unit } from './types.js';
import { normalizeText } from './normalize.js';

export function flatten(t: Transcript): Unit[] {
  const units: Unit[] = [];
  for (const p of t.paragraphs) {
    p.sentences.forEach((s, i) => {
      units.push({
        key: `${t.id}:${p.id}:${s.id}`,
        paraId: p.id,
        speaker: p.speaker,
        page: p.page,
        text: s.text,
        norm: normalizeText(s.text),
        unintelligible: s.unintelligible,
        paraStart: i === 0,
        paraEnd: i === p.sentences.length - 1,
        index: units.length,
      });
    });
  }
  return units;
}

type Op =
  | { type: 'match'; a: Unit; b: Unit }
  | { type: 'delete'; a: Unit }
  | { type: 'insert'; b: Unit }
  | { type: 'move'; a: Unit[]; b: Unit[] };

/** 基于归一化文本的 LCS，返回有序操作流。 */
function lcsOps(aa: Unit[], bb: Unit[]): Op[] {
  const n = aa.length;
  const m = bb.length;
  // dp[i][j] = aa[i:] 与 bb[j:] 的 LCS 长度
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const ai = aa[i]!;
      const bj = bb[j]!;
      dp[i]![j] =
        ai.norm === bj.norm
          ? dp[i + 1]![j + 1]! + 1
          : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const ai = aa[i]!;
    const bj = bb[j]!;
    if (ai.norm === bj.norm) {
      ops.push({ type: 'match', a: ai, b: bj });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      ops.push({ type: 'delete', a: ai });
      i++;
    } else {
      ops.push({ type: 'insert', b: bj });
      j++;
    }
  }
  while (i < n) ops.push({ type: 'delete', a: aa[i++]! });
  while (j < m) ops.push({ type: 'insert', b: bb[j++]! });
  return ops;
}

/**
 * 移动检测：删除单元与新增单元若归一化文本一致，配对为移动，
 * 避免把段落顺序调整误判为整段删除 + 新增。
 * 连续配对的单元合并为一个 move 操作（整段移动）。
 */
function fuseMoves(ops: Op[]): Op[] {
  const insByNorm = new Map<string, number[]>();
  ops.forEach((op, i) => {
    if (op.type === 'insert') {
      const list = insByNorm.get(op.b.norm) ?? [];
      list.push(i);
      insByNorm.set(op.b.norm, list);
    }
  });
  // del 下标 -> ins 下标
  const pairs = new Map<number, number>();
  ops.forEach((op, i) => {
    if (op.type !== 'delete') return;
    const queue = insByNorm.get(op.a.norm);
    if (queue && queue.length > 0) pairs.set(i, queue.shift()!);
  });
  if (pairs.size === 0) return ops;
  const insConsumed = new Set(pairs.values());
  const out: Op[] = [];
  let idx = 0;
  while (idx < ops.length) {
    const ins = pairs.get(idx);
    if (ins !== undefined) {
      // 尝试向后扩展为连续块（del 连续且 ins 连续）
      const aUnits: Unit[] = [(ops[idx] as { a: Unit }).a];
      const bUnits: Unit[] = [(ops[ins] as { b: Unit }).b];
      let dNext = idx + 1;
      let iNext = ins + 1;
      while (pairs.get(dNext) === iNext) {
        aUnits.push((ops[dNext] as { a: Unit }).a);
        bUnits.push((ops[iNext] as { b: Unit }).b);
        dNext++;
        iNext++;
      }
      out.push({ type: 'move', a: aUnits, b: bUnits });
      idx = dNext;
      continue;
    }
    if (ops[idx]!.type === 'insert' && insConsumed.has(idx)) {
      idx++; // 已被 move 吸收的插入
      continue;
    }
    out.push(ops[idx]!);
    idx++;
  }
  return out;
}

/** 归一化文本的字符级相似度（LCS 长度 / 较长者长度）。 */
function similarity(x: string, y: string): number {
  if (x === y) return 1;
  const n = x.length;
  const m = y.length;
  if (n === 0 || m === 0) return 0;
  let prev = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    const cur = new Array<number>(m + 1).fill(0);
    for (let j = 1; j <= m; j++) {
      cur[j] =
        x[i - 1] === y[j - 1]
          ? prev[j - 1]! + 1
          : Math.max(prev[j]!, cur[j - 1]!);
    }
    prev = cur;
  }
  return prev[m]! / Math.max(n, m);
}

const SUBSTITUTE_THRESHOLD = 0.35;

/**
 * 替换配对：相邻的删除/新增块中，相似度高（或一方为不可识别
 * 标记）的单元两两配对为内容差异行，而非独立的删除与新增。
 */
function fuseSubstitutions(ops: Op[]): Op[] {
  const out: Op[] = [];
  let i = 0;
  while (i < ops.length) {
    const op = ops[i]!;
    if (op.type !== 'delete' && op.type !== 'insert') {
      out.push(op);
      i++;
      continue;
    }
    const dels: Unit[] = [];
    const inss: Unit[] = [];
    while (i < ops.length) {
      const o = ops[i]!;
      if (o.type === 'delete') dels.push(o.a);
      else if (o.type === 'insert') inss.push(o.b);
      else break;
      i++;
    }
    const usedIns = new Set<number>();
    const pairedIns = new Set<number>();
    for (const d of dels) {
      let best = -1;
      let bestSim = 0;
      inss.forEach((c, ci) => {
        if (usedIns.has(ci)) return;
        const sim =
          d.unintelligible !== c.unintelligible && (d.unintelligible || c.unintelligible)
            ? 1 // 不可识别标记与解析文本优先配对
            : similarity(d.norm, c.norm);
        if (sim > bestSim) {
          bestSim = sim;
          best = ci;
        }
      });
      if (best >= 0 && bestSim >= SUBSTITUTE_THRESHOLD) {
        usedIns.add(best);
        pairedIns.add(best);
        out.push({ type: 'match', a: d, b: inss[best]! });
      } else {
        out.push({ type: 'delete', a: d });
      }
    }
    inss.forEach((c, ci) => {
      if (!pairedIns.has(ci)) out.push({ type: 'insert', b: c });
    });
  }
  return out;
}

/** 为匹配对计算属性差异标记。 */
function attrFlags(a: Unit, b: Unit): import('./types.js').AttrFlag[] {
  const flags: import('./types.js').AttrFlag[] = [];
  if (a.speaker !== b.speaker) flags.push('speaker-diff');
  if (a.page !== b.page) flags.push('page-diff');
  if (a.unintelligible !== b.unintelligible) flags.push('unintelligible-diff');
  if (a.paraStart !== b.paraStart || a.paraEnd !== b.paraEnd)
    flags.push('segmentation-diff');
  return flags;
}

function classifyMatch(a: Unit, b: Unit): AlignRow['kind'] {
  if (a.text === b.text) return 'identical';
  if (a.norm === b.norm) return 'format';
  return 'content';
}

/**
 * 对齐两份转录稿，返回有序对齐行。
 * 行的展示顺序以 B 为主线，删除行锚定在 A 的相邻位置。
 */
export function align(ta: Transcript, tb: Transcript): AlignRow[] {
  const ua = flatten(ta);
  const ub = flatten(tb);
  const ops = fuseSubstitutions(fuseMoves(lcsOps(ua, ub)));
  const rows: AlignRow[] = [];
  let seq = 0;
  for (const op of ops) {
    const id = `row-${seq++}`;
    switch (op.type) {
      case 'match': {
        rows.push({
          id,
          kind: classifyMatch(op.a, op.b),
          a: [op.a],
          b: [op.b],
          attrs: attrFlags(op.a, op.b),
          aIndex: op.a.index,
          bIndex: op.b.index,
        });
        break;
      }
      case 'delete':
        rows.push({
          id,
          kind: 'delete',
          a: [op.a],
          b: [],
          attrs: [],
          aIndex: op.a.index,
        });
        break;
      case 'insert':
        rows.push({
          id,
          kind: 'insert',
          a: [],
          b: [op.b],
          attrs: [],
          bIndex: op.b.index,
        });
        break;
      case 'move': {
        const flags = new Set<import('./types.js').AttrFlag>();
        const len = Math.min(op.a.length, op.b.length);
        for (let i = 0; i < len; i++) {
          for (const f of attrFlags(op.a[i]!, op.b[i]!)) flags.add(f);
        }
        rows.push({
          id,
          kind: 'move',
          a: op.a,
          b: op.b,
          attrs: [...flags],
          aIndex: op.a[0]?.index,
          bIndex: op.b[0]?.index,
        });
        break;
      }
    }
  }
  return rows;
}

/** 统计：纯格式差异与内容差异分开计数。 */
export interface AlignStats {
  identical: number;
  formatOnly: number;
  content: number;
  insert: number;
  delete: number;
  move: number;
  speakerDiff: number;
  pageDiff: number;
  unintelligibleDiff: number;
  segmentationDiff: number;
}

export function statsOf(rows: AlignRow[]): AlignStats {
  const s: AlignStats = {
    identical: 0,
    formatOnly: 0,
    content: 0,
    insert: 0,
    delete: 0,
    move: 0,
    speakerDiff: 0,
    pageDiff: 0,
    unintelligibleDiff: 0,
    segmentationDiff: 0,
  };
  for (const r of rows) {
    if (r.kind === 'identical') s.identical++;
    else if (r.kind === 'format') s.formatOnly++;
    else if (r.kind === 'content') s.content++;
    else if (r.kind === 'insert') s.insert++;
    else if (r.kind === 'delete') s.delete++;
    else if (r.kind === 'move') s.move++;
    if (r.attrs.includes('speaker-diff')) s.speakerDiff++;
    if (r.attrs.includes('page-diff')) s.pageDiff++;
    if (r.attrs.includes('unintelligible-diff')) s.unintelligibleDiff++;
    if (r.attrs.includes('segmentation-diff')) s.segmentationDiff++;
  }
  return s;
}

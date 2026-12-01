import type { MergeResult } from './types';

export type DiffOpType = 'equal' | 'add' | 'remove';

export interface DiffOp {
  type: DiffOpType;
  lines: string[];
}

/** 基于 LCS 的行级差异（Myers 思路的动态规划实现）。 */
export function diffLines(a: string[], b: string[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops: DiffOp[] = [];
  const push = (type: DiffOpType, line: string) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.lines.push(line);
    else ops.push({ type, lines: [line] });
  };

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push('remove', a[i]);
      i += 1;
    } else {
      push('add', b[j]);
      j += 1;
    }
  }
  while (i < n) {
    push('remove', a[i]);
    i += 1;
  }
  while (j < m) {
    push('add', b[j]);
    j += 1;
  }
  return ops;
}

export function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  return text.split(/\r?\n/);
}

export function joinLines(lines: string[]): string {
  return lines.join('\n');
}

/**
 * 三方合并：base 为共同祖先，ours/theirs 为两个分支的当前文本。
 * 双方修改不同区域时自动合并；修改同一区域且结果不同则插入冲突标记并标记 conflict。
 */
export function threeWayMerge(baseText: string, oursText: string, theirsText: string): MergeResult {
  const base = splitLines(baseText);
  const ours = splitLines(oursText);
  const theirs = splitLines(theirsText);

  const oursRegions = changeRegions(base, ours);
  const theirsRegions = changeRegions(base, theirs);

  const merged: string[] = [];
  let conflict = false;
  let cursor = 0;
  let oi = 0;
  let ti = 0;

  while (oi < oursRegions.length || ti < theirsRegions.length) {
    const oursRegion = oursRegions[oi];
    const theirsRegion = theirsRegions[ti];
    const start = Math.min(
      oursRegion?.start ?? base.length,
      theirsRegion?.start ?? base.length
    );

    if (start > cursor) {
      merged.push(...base.slice(cursor, start));
      cursor = start;
    }

    const groupOurs: ChangeRegion[] = [];
    const groupTheirs: ChangeRegion[] = [];
    let end = start;

    if (oursRegion && oursRegion.start === start) {
      groupOurs.push(oursRegion);
      end = Math.max(end, oursRegion.end);
      oi += 1;
    }
    if (theirsRegion && theirsRegion.start === start) {
      groupTheirs.push(theirsRegion);
      end = Math.max(end, theirsRegion.end);
      ti += 1;
    }

    // 吸收所有与当前分组相交的后续区域（同一 base 区间被双方改动）。
    let grew = true;
    while (grew) {
      grew = false;
      while (oursRegions[oi] && oursRegions[oi].start < end) {
        groupOurs.push(oursRegions[oi]);
        end = Math.max(end, oursRegions[oi].end);
        oi += 1;
        grew = true;
      }
      while (theirsRegions[ti] && theirsRegions[ti].start < end) {
        groupTheirs.push(theirsRegions[ti]);
        end = Math.max(end, theirsRegions[ti].end);
        ti += 1;
        grew = true;
      }
    }

    const oursLines = groupOurs.flatMap((region) => region.replacement);
    const theirsLines = groupTheirs.flatMap((region) => region.replacement);

    if (groupOurs.length > 0 && groupTheirs.length > 0) {
      if (oursLines.join('\n') === theirsLines.join('\n')) {
        merged.push(...oursLines);
      } else {
        conflict = true;
        merged.push('<<<<<<< 当前分支');
        merged.push(...oursLines);
        merged.push('=======');
        merged.push(...theirsLines);
        merged.push('>>>>>>> 来源分支');
      }
    } else if (groupOurs.length > 0) {
      merged.push(...oursLines);
    } else {
      merged.push(...theirsLines);
    }

    cursor = end;
  }

  if (cursor < base.length) {
    merged.push(...base.slice(cursor));
  }

  return { text: joinLines(merged), conflict };
}

interface ChangeRegion {
  /** base 中的起始行（含） */
  start: number;
  /** base 中的结束行（不含）；start === end 表示纯插入 */
  end: number;
  /** 替换该区间后的行（空数组表示删除） */
  replacement: string[];
}

/** 将相对 base 的差异折叠为互不重叠的变更区域序列。 */
function changeRegions(base: string[], other: string[]): ChangeRegion[] {
  const ops = diffLines(base, other);
  const regions: ChangeRegion[] = [];
  let baseIndex = 0;

  for (const op of ops) {
    if (op.type === 'equal') {
      baseIndex += op.lines.length;
      continue;
    }
    const last = regions[regions.length - 1];
    if (last && last.end === baseIndex) {
      if (op.type === 'remove') {
        last.end += op.lines.length;
        baseIndex += op.lines.length;
      } else {
        last.replacement.push(...op.lines);
      }
    } else if (op.type === 'remove') {
      regions.push({ start: baseIndex, end: baseIndex + op.lines.length, replacement: [] });
      baseIndex += op.lines.length;
    } else {
      regions.push({ start: baseIndex, end: baseIndex, replacement: [...op.lines] });
    }
  }

  return mergeAdjacentRegions(regions);
}

function mergeAdjacentRegions(regions: ChangeRegion[]): ChangeRegion[] {
  const merged: ChangeRegion[] = [];
  for (const region of regions) {
    const last = merged[merged.length - 1];
    if (last && last.end === region.start) {
      last.end = region.end;
      last.replacement.push(...region.replacement);
    } else {
      merged.push({ ...region, replacement: [...region.replacement] });
    }
  }
  return merged;
}

/**
 * 最长公共子序列对齐工具。
 *
 * 同一份对齐逻辑复用于两个层级：
 * 1. 条款内「语义片段」序列对齐 —— 决定 sid 继承与新增/删除/替换；
 * 2. 替换片段的「字符」序列对齐 —— 生成逐字符红线。
 */

export type AlignOp<T> =
  | { type: 'keep'; left: T; right: T }
  | { type: 'remove'; left: T }
  | { type: 'insert'; right: T }

/**
 * 基于 LCS 表的序列对齐。
 * 相等判断可自定义：片段层用归一化文本，字符层直接相等。
 */
export function lcsAlign<T>(
  left: T[],
  right: T[],
  equals: (a: T, b: T) => boolean = (a, b) => a === b
): AlignOp<T>[] {
  const rows = left.length
  const cols = right.length
  const table: number[][] = Array.from({ length: rows + 1 }, () =>
    new Array<number>(cols + 1).fill(0)
  )

  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let col = cols - 1; col >= 0; col -= 1) {
      table[row][col] = equals(left[row], right[col])
        ? table[row + 1][col + 1] + 1
        : Math.max(table[row + 1][col], table[row][col + 1])
    }
  }

  const ops: AlignOp<T>[] = []
  let row = 0
  let col = 0
  while (row < rows && col < cols) {
    if (equals(left[row], right[col])) {
      ops.push({ type: 'keep', left: left[row], right: right[col] })
      row += 1
      col += 1
    } else if (table[row + 1][col] >= table[row][col + 1]) {
      ops.push({ type: 'remove', left: left[row] })
      row += 1
    } else {
      ops.push({ type: 'insert', right: right[col] })
      col += 1
    }
  }
  while (row < rows) {
    ops.push({ type: 'remove', left: left[row] })
    row += 1
  }
  while (col < cols) {
    ops.push({ type: 'insert', right: right[col] })
    col += 1
  }
  return ops
}

/**
 * 将相邻的 remove + insert 合并为替换对，保留剩余的增删操作。
 * 返回的每个元素对应一个可批注差异片段。
 */
export interface ChangePair<T> {
  kind: 'keep' | 'add' | 'del' | 'replace'
  oldItem: T | null
  newItem: T | null
}

/** 基于 LCS 长度的字符相似度，用于区分「替换」与「独立增删」。 */
function similarity(left: string, right: string): number {
  if (!left.length && !right.length) return 1
  const common = lcsAlign(Array.from(left), Array.from(right)).filter(
    (op) => op.type === 'keep'
  ).length
  return common / Math.max(left.length, right.length)

}

const REPLACE_SIMILARITY = 0.55

export function pairChanges<T>(
  ops: AlignOp<T>[],
  toText: (item: T) => string = (item) => String(item)
): ChangePair<T>[] {
  const pairs: ChangePair<T>[] = []
  let index = 0
  while (index < ops.length) {
    const op = ops[index]
    if (op.type === 'keep') {
      pairs.push({ kind: 'keep', oldItem: op.left, newItem: op.right })
      index += 1
      continue
    }
    const removed: T[] = []
    const inserted: T[] = []
    while (index < ops.length && ops[index].type !== 'keep') {
      const current = ops[index]
      if (current.type === 'remove') removed.push(current.left)
      else inserted.push(current.right)
      index += 1
    }
    const pairCount = Math.max(removed.length, inserted.length)
    for (let pairIndex = 0; pairIndex < pairCount; pairIndex += 1) {
      const oldItem = removed[pairIndex] ?? null
      const newItem = inserted[pairIndex] ?? null
      if (oldItem && newItem) {
        const leftText = toText(oldItem)
        const rightText = toText(newItem)
        const isReplace = similarity(leftText, rightText) >= REPLACE_SIMILARITY
        pairs.push({
          kind: isReplace ? 'replace' : 'del',
          oldItem,
          newItem: isReplace ? newItem : null
        })
        if (!isReplace) {
          pairs.push({ kind: 'add', oldItem: null, newItem })
        }
      } else {
        pairs.push({ kind: oldItem ? 'del' : 'add', oldItem, newItem })
      }
    }
  }
  return pairs
}

// 用三套样例 CSV 验证归并引擎：可追溯性、冲突检测、消解与导出
import { readFileSync } from 'node:fs'
import { parseCsv, toCsv } from '../src/csv.ts'
import { guessMapping } from '../src/guess.ts'
import { canonicalize, findConflicts, buildMergedRows } from '../src/merge.ts'
import { CANONICAL_FIELDS } from '../src/types.ts'

const names = ['batch-a.csv', 'batch-b.csv', 'batch-c.csv']
const batches = names.map((name, i) => {
  const parsed = parseCsv(readFileSync(`public/samples/${name}`, 'utf8'))
  const headers = parsed[0].map((h) => h.trim())
  const mapping = guessMapping(headers)
  const done = CANONICAL_FIELDS.every((f) => mapping[f.key] !== null)
  if (!done) throw new Error(`${name} 自动映射不完整: ${JSON.stringify(mapping)}`)
  return { id: `b${i}`, name, headers, rows: parsed.slice(1), mapping, mappingDone: done }
})
console.log('✓ 三套样例均完成自动映射')

const records = canonicalize(batches)
if (records.length !== 15) throw new Error(`期望 15 条规范记录，实际 ${records.length}`)
if (!records.every((r) => r.provenance.fileName && r.provenance.rowNumber > 0))
  throw new Error('存在缺失来源信息的记录')
console.log('✓ 15 条记录均带来源文件与原始行号')

const { unique, conflicts } = findConflicts(records)
const conflictIds = conflicts.map((c) => c.sampleId).sort()
if (JSON.stringify(conflictIds) !== JSON.stringify(['S002', 'S003', 'S004', 'S008']))
  throw new Error(`冲突组不符预期: ${conflictIds}`)
console.log('✓ 检出 4 组冲突:', conflictIds.join(', '))

// 未消解时：冲突样本不得出现在输出中
let { rows, unresolved } = buildMergedRows(unique, conflicts)
if (unresolved.length !== 4) throw new Error('未消解计数错误')
if (rows.some((r) => conflictIds.includes(r.values.sampleId)))
  throw new Error('未消解冲突被静默写入结果')
console.log('✓ 未消解冲突未进入输出（无静默覆盖）')

// 消解：S002 保留末条，S003 手工改写，S004 保留首条，S008 建立新版本
const byId = Object.fromEntries(conflicts.map((c) => [c.sampleId, c]))
byId['S002'].resolution = { kind: 'keep-right' }
byId['S003'].resolution = {
  kind: 'manual',
  manualValues: { ...byId['S003'].records[0].values, collectedAt: '2026-01-11 09:00' },
}
byId['S004'].resolution = { kind: 'keep-left' }
byId['S008'].resolution = { kind: 'new-version' }
;({ rows, unresolved } = buildMergedRows(unique, conflicts))
if (unresolved.length !== 0) throw new Error('仍有未消解冲突')

const s002 = rows.find((r) => r.values.sampleId === 'S002')
if (s002.values.containerCapacity !== '50mL') throw new Error('keep-right 取值错误')
const s003 = rows.find((r) => r.values.sampleId === 'S003')
if (s003.values.collectedAt !== '2026-01-11 09:00') throw new Error('manual 取值错误')
const s008 = rows.filter((r) => r.values.sampleId === 'S008')
if (s008.length !== 3 || s008.some((r, i) => r.version !== i + 1))
  throw new Error('new-version 应产生 3 个递增版本')
if (!rows.every((r) => r.sources.length > 0)) throw new Error('存在无来源的输出行')
console.log('✓ 四种消解方式结果正确，全部输出行可追溯')

const csv = toCsv(
  ['样本号', '采集时间', '受试批次', '容器容量', '版本', '来源'],
  rows.map((r) => [
    r.values.sampleId, r.values.collectedAt, r.values.subjectBatch,
    r.values.containerCapacity, `v${r.version}`,
    r.sources.map((s) => `${s.fileName}#${s.rowNumber}`).join('；'),
  ]),
)
console.log('✓ 导出 CSV 共', rows.length, '行')
console.log('全部验证通过')

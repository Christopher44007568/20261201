import type { NormalizeResult, NormalizerStep, RuleConfig, RuleVersion } from './types'

const SEPARATOR_CHARS = /[-_./\\: ]+/g

function applyAlias(id: string, version: RuleVersion): string {
  const aliases = version.prefixAliases
  // 最长别名优先，避免短别名抢占
  const keys = Object.keys(aliases).sort((a, b) => b.length - a.length)
  const upper = id.toUpperCase()
  for (const alias of keys) {
    if (!alias) continue
    const canonical = aliases[alias]
    // 已是规范前缀则无需替换
    if (upper.startsWith(canonical.toUpperCase())) continue
    if (!upper.startsWith(alias.toUpperCase())) continue
    // 边界检查：别名后不得紧跟字母或数字（除非别名本身以分隔符结尾）
    const next = id[alias.length]
    if (next && /[A-Za-z0-9]/.test(next) && !/[^A-Za-z0-9]$/.test(alias)) continue
    return canonical + id.slice(alias.length)
  }
  return id
}

function applyCase(id: string, version: RuleVersion): string {
  if (version.caseMode === 'upper') return id.toUpperCase()
  if (version.caseMode === 'lower') return id.toLowerCase()
  return id
}

function applySeparator(id: string, version: RuleVersion): string {
  return id.replace(SEPARATOR_CHARS, version.separator)
}

function applyPad(id: string, version: RuleVersion): string {
  const width = version.padWidth
  if (width <= 0) return id
  // 对每段纯数字补零到指定宽度；超过宽度的保持原样
  return id.replace(/\d+/g, (num) =>
    num.length < width ? num.padStart(width, '0') : num,
  )
}

const STEP_FN: Record<NormalizerStep, (id: string, v: RuleVersion) => string> = {
  alias: applyAlias,
  case: applyCase,
  separator: applySeparator,
  pad: applyPad,
}

export const DEFAULT_STEP_ORDER: NormalizerStep[] = ['alias', 'case', 'separator', 'pad']

/**
 * 按规则版本与步骤优先级对编号做归一化。
 * 记录每一步的中间键，用于后续归因（识别变体成因）。
 */
export function normalizeId(
  rawId: string,
  version: RuleVersion,
  config: RuleConfig,
): NormalizeResult {
  const order = config.stepOrder.length ? config.stepOrder : DEFAULT_STEP_ORDER
  let current = rawId.trim()
  const stepKeys = {} as Record<NormalizerStep, string>
  const appliedSteps: NormalizerStep[] = []
  for (const step of order) {
    const next = STEP_FN[step](current, version)
    if (next !== current && !appliedSteps.includes(step)) {
      appliedSteps.push(step)
    }
    current = next
    stepKeys[step] = current
  }
  // 未在 order 中出现的步骤（不应发生）以最终键填充
  for (const step of DEFAULT_STEP_ORDER) {
    if (!(step in stepKeys)) stepKeys[step] = current
  }
  return { canonicalKey: current, stepKeys, appliedSteps }
}

/** 预编译：对大批量数据，把 version+config 闭包缓存 */
export function makeNormalizer(version: RuleVersion, config: RuleConfig) {
  return (rawId: string) => normalizeId(rawId, version, config)
}

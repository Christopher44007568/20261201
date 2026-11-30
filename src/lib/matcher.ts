import type {
  CandidateDecision,
  DuplicateCandidate,
  FieldChoice,
  InstitutionRecord,
  MatchSignal,
  MergeChoices,
  ScreeningOptions,
} from '../types'
import {
  addressesShareRegion,
  compareAddresses,
  levenshteinSimilarity,
  normalizeExternalId,
  normalizeInstitutionName,
  stripLegalSuffix,
} from './normalize'

export const DEFAULT_SCREENING_OPTIONS: ScreeningOptions = {
  minScore: 55,
  includeAddress: true,
  includeAbbreviation: true,
}

export function candidateIdFor(leftId: string, rightId: string): string {
  return [leftId, rightId].sort().join('::')
}

function normalizedAliases(record: InstitutionRecord): string[] {
  return Array.from(
    new Set(record.aliases.map((alias) => normalizeInstitutionName(alias)).filter(Boolean)),
  )
}

function matchName(
  left: InstitutionRecord,
  right: InstitutionRecord,
  options: ScreeningOptions,
): MatchSignal[] {
  const leftName = normalizeInstitutionName(left.name)
  const rightName = normalizeInstitutionName(right.name)
  const signals: MatchSignal[] = []

  if (leftName === rightName) {
    signals.push({
      code: 'name_exact',
      label: '名称归一后一致',
      detail: '简繁体、全半角与标点差异已消除',
      points: 55,
      tone: 'positive',
    })
  } else {
    const leftStem = stripLegalSuffix(left.name)
    const rightStem = stripLegalSuffix(right.name)
    const similarity = levenshteinSimilarity(leftName, rightName)
    const shorter = leftName.length <= rightName.length ? leftName : rightName
    const longer = leftName.length <= rightName.length ? rightName : leftName
    const containment = shorter.length >= 4 && longer.includes(shorter)
    const stemExact = leftStem.length >= 4 && leftStem === rightStem

    if (stemExact || (containment && options.includeAbbreviation)) {
      const detail = stemExact
        ? '去除组织形式后缀后，名称主干一致'
        : `“${shorter}”是另一名称的简称或包含片段`
      signals.push({
        code: 'abbreviation',
        label: '简称 / 主体包含',
        detail,
        points: stemExact ? 31 : 27,
        tone: 'positive',
      })
    }
    if (similarity >= 0.78 && similarity < 1) {
      signals.push({
        code: 'name_fuzzy',
        label: '名称高度相似',
        detail: `字符相似度 ${Math.round(similarity * 100)}%，仅少量字符不同`,
        points: Math.round(16 + similarity * 14),
        tone: 'positive',
      })
    }
  }

  const leftAliases = normalizedAliases(left)
  const rightAliases = normalizedAliases(right)
  const crossAlias = leftAliases.find((alias) =>
    rightAliases.includes(alias) || rightName.includes(alias) || alias.includes(rightName),
  )
  const aliasToName =
    leftAliases.some((alias) => alias.length >= 3 && rightName.includes(alias)) ||
    rightAliases.some((alias) => alias.length >= 3 && leftName.includes(alias))
  if (crossAlias || aliasToName) {
    signals.push({
      code: 'alias',
      label: '别名交叉命中',
      detail: crossAlias ? `双方共用别名“${crossAlias}”` : '一方别名出现在另一机构名称中',
      points: 25,
      tone: 'positive',
    })
  }
  return signals
}

function matchExternalId(left: InstitutionRecord, right: InstitutionRecord): MatchSignal[] {
  if (!left.externalId.trim() || !right.externalId.trim()) return []
  const leftId = normalizeExternalId(left.externalId)
  const rightId = normalizeExternalId(right.externalId)
  if (leftId === rightId) {
    return [
      {
        code: 'external_id',
        label: '外部编号一致',
        detail: `忽略大小写与分隔符后均为 ${left.externalId}`,
        points: 60,
        tone: 'positive',
      },
    ]
  }
  return [
    {
      code: 'external_id_conflict',
      label: '外部编号冲突',
      detail: '两边均有编号但内容不同，可信度已下调',
      points: -18,
      tone: 'warning',
    },
  ]
}

function matchAddress(left: InstitutionRecord, right: InstitutionRecord): MatchSignal[] {
  const comparison = compareAddresses(left.address, right.address)
  if (comparison.kind === 'exact') {
    return [
      {
        code: 'address_exact',
        label: '地址归一后一致',
        detail: '行政区、道路、门牌与楼层信息完全对应',
        points: 16,
        tone: 'positive',
      },
    ]
  }
  if (comparison.kind === 'reordered') {
    return [
      {
        code: 'address_reordered',
        label: '地址换序命中',
        detail: `${comparison.sharedTokenCount}/${comparison.tokenCount} 个关键地址片段一致，仅排列顺序不同`,
        points: 15,
        tone: 'positive',
      },
    ]
  }
  if (comparison.kind === 'partial') {
    return [
      {
        code: 'address_partial',
        label: '地址片段重合',
        detail: `${comparison.sharedTokenCount} 个道路、门牌或楼宇片段相同`,
        points: 7,
        tone: 'neutral',
      },
    ]
  }
  return []
}

export function screenDuplicates(
  records: InstitutionRecord[],
  options: ScreeningOptions = DEFAULT_SCREENING_OPTIONS,
): DuplicateCandidate[] {
  const candidates: DuplicateCandidate[] = []
  for (let leftIndex = 0; leftIndex < records.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < records.length; rightIndex += 1) {
      const left = records[leftIndex]
      const right = records[rightIndex]
      const nameSignals = matchName(left, right, options)
      const externalSignals = matchExternalId(left, right)
      const addressSignals = options.includeAddress ? matchAddress(left, right) : []
      const hasIdentitySignal = [...nameSignals, ...externalSignals].some(
        (signal) => signal.code !== 'external_id_conflict',
      )
      if (!hasIdentitySignal) continue

      const signals = [...nameSignals, ...externalSignals, ...addressSignals]
      if (
        options.includeAddress &&
        addressSignals.length === 0 &&
        addressesShareRegion(left.address, right.address)
      ) {
        signals.push({
          code: 'region',
          label: '同城区',
          detail: '地址指向相同城市与区县',
          points: 2,
          tone: 'neutral',
        })
      }
      const rawScore = signals.reduce((total, signal) => total + signal.points, 0)
      const score = Math.max(0, Math.min(99, rawScore))
      if (score < options.minScore) continue

      const comparison = compareAddresses(left.address, right.address)
      candidates.push({
        id: candidateIdFor(left.id, right.id),
        leftId: left.id,
        rightId: right.id,
        score,
        signals,
        addressTokenCount: comparison.tokenCount,
      })
    }
  }
  return candidates.sort((left, right) => right.score - left.score)
}

export function openCandidates(
  candidates: DuplicateCandidate[],
  decisions: Record<string, CandidateDecision>,
): DuplicateCandidate[] {
  return candidates.filter((candidate) => !decisions[candidate.id])
}

export function scoreLabel(score: number): '高置信' | '待核对' | '弱关联' {
  if (score >= 80) return '高置信'
  if (score >= 62) return '待核对'
  return '弱关联'
}

function chooseField<T>(leftValue: T, rightValue: T, choice: FieldChoice): T {
  return choice === 'right' ? rightValue : leftValue
}

function uniqueValues(values: string[]): string[] {
  const seen = new Set<string>()
  return values.filter((value) => {
    const key = normalizeInstitutionName(value)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function buildMergedRecord(
  left: InstitutionRecord,
  right: InstitutionRecord,
  choices: MergeChoices,
  mergedId: string,
): InstitutionRecord {
  const sourceNames = Array.from(new Set([left.source, right.source]))
  const aliasPool = uniqueValues([...left.aliases, ...right.aliases, left.name, right.name])
  let aliases =
    choices.aliases === 'union'
      ? aliasPool
      : choices.aliases === 'right'
        ? uniqueValues([...right.aliases, left.name])
        : uniqueValues([...left.aliases, right.name])
  const chosenName = chooseField(left.name, right.name, choices.name)
  aliases = aliases.filter((alias) => normalizeInstitutionName(alias) !== normalizeInstitutionName(chosenName))

  const externalIds = uniqueValues([left.externalId, right.externalId].filter(Boolean))
  const externalId =
    choices.externalId === 'union' && externalIds.length > 1
      ? externalIds.join(' / ')
      : chooseField(left.externalId, right.externalId, choices.externalId)

  return {
    id: mergedId,
    name: chosenName,
    aliases,
    address: chooseField(left.address, right.address, choices.address),
    externalId,
    source: sourceNames.join(' + '),
    importedAt: [left.importedAt, right.importedAt].sort().at(-1) ?? new Date().toISOString(),
    mergedFrom: [...(left.mergedFrom ?? [left.id]), ...(right.mergedFrom ?? [right.id])],
    notes: [left.notes, right.notes].filter(Boolean).join('；') || undefined,
  }
}

export function defaultMergeChoices(
  left: InstitutionRecord,
  right: InstitutionRecord,
): MergeChoices {
  const leftExt = normalizeExternalId(left.externalId)
  const rightExt = normalizeExternalId(right.externalId)
  return {
    name: left.name.length >= right.name.length ? 'left' : 'right',
    aliases: 'union',
    address: left.address.length >= right.address.length ? 'left' : 'right',
    externalId: leftExt || !rightExt ? 'left' : 'right',
  }
}

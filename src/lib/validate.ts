import type { BibEntry, EntryIssue, IssueCode, MergeGroup, SourceFile } from './types'
import { isValidDoi, isValidPages, isValidYear, normalizeDoi, normalizePages } from './normalize'

export interface ValidationOptions {
  requireDoi: boolean
  requireIssue: boolean
  requireVolumeForArticle: boolean
  checkUncited: boolean
}

export const DEFAULT_OPTIONS: ValidationOptions = {
  requireDoi: false,
  requireIssue: false,
  requireVolumeForArticle: true,
  checkUncited: true
}

function issue(code: IssueCode, severity: 'error' | 'warning', message: string): EntryIssue {
  return { code, severity, message }
}

export function validateEntries(
  entries: BibEntry[],
  mergeGroups: MergeGroup[],
  citedKeys: Set<string>,
  options: ValidationOptions
): Record<string, EntryIssue[]> {
  const result: Record<string, EntryIssue[]> = {}
  const keyOwners = new Map<string, string[]>()
  const mergedEntryIds = new Set(mergeGroups.flatMap((group) => group.entryIds))

  for (const entry of entries) {
    const list: EntryIssue[] = []
    if (!entry.key) list.push(issue('MISSING_KEY', 'error', '缺少引用键'))
    if (entry.authors.length === 0) list.push(issue('MISSING_AUTHOR', 'error', '缺少作者信息'))
    if (!entry.year) {
      list.push(issue('MISSING_YEAR', 'error', '缺少出版年份'))
    } else if (!isValidYear(entry.year)) {
      list.push(issue('INVALID_YEAR', 'error', `年份格式无效：${entry.year}`))
    }
    if (!entry.title.trim()) list.push(issue('MISSING_TITLE', 'error', '缺少标题'))
    if (entry.type === 'article' && options.requireVolumeForArticle && !entry.volume.trim()) {
      list.push(issue('MISSING_VOLUME', 'warning', '期刊文章缺少卷号'))
    }
    if (entry.type === 'article' && options.requireIssue && !entry.issue.trim()) {
      list.push(issue('MISSING_ISSUE', 'warning', '期刊文章缺少期号'))
    }
    if (options.requireDoi && !entry.doi.trim()) {
      list.push(issue('MISSING_DOI', 'warning', '缺少 DOI'))
    }
    if (entry.doi.trim() && !isValidDoi(normalizeDoi(entry.doi))) {
      list.push(issue('INVALID_DOI', 'error', `DOI 格式无效：${entry.doi}`))
    }
    if (entry.pages.trim() && !isValidPages(normalizePages(entry.pages))) {
      list.push(issue('INVALID_PAGES', 'warning', `页码格式异常：${entry.pages}`))
    }
    if (options.checkUncited && entry.key && !citedKeys.has(entry.key)) {
      list.push(issue('UNCITED_KEY', 'warning', '书目条目不被正文引用'))
    }
    if (mergedEntryIds.has(entry.id)) {
      list.push(issue('DUPLICATE_RECORD', 'warning', '检测到重复文献，已合并到同一核对组'))
    }
    result[entry.id] = list

    const owners = keyOwners.get(entry.key)
    if (entry.key) {
      if (owners) owners.push(entry.id)
      else keyOwners.set(entry.key, [entry.id])
    }
  }

  for (const [key, owners] of keyOwners) {
    if (owners.length > 1) {
      for (const owner of owners) {
        result[owner].push(issue('DUPLICATE_KEY', 'error', `引用键 ${key} 被 ${owners.length} 条记录共用`))
      }
    }
  }
  return result
}

export function citationOnlyIssues(unresolvedKeys: string[]): EntryIssue[] {
  return unresolvedKeys.map((key) =>
    issue('CITATION_MISSING', 'error', `正文引用键 ${key} 在书目中不存在`)
  )
}

export function summarize(issues: Record<string, EntryIssue[]>, sources: SourceFile[]) {
  const all = Object.values(issues).flat()
  return {
    sources: sources.length,
    errors: all.filter((item) => item.severity === 'error').length,
    warnings: all.filter((item) => item.severity === 'warning').length,
    errorCodes: new Set(all.filter((item) => item.severity === 'error').map((item) => item.code)),
    warningCodes: new Set(all.filter((item) => item.severity === 'warning').map((item) => item.code))
  }
}

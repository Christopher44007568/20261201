import { useMemo, useState } from 'react'
import {
  Building2,
  Download,
  GitMerge,
  Plus,
  Search,
  Tags,
} from 'lucide-react'
import type { InstitutionRecord } from '../types'

interface DirectoryPageProps {
  records: InstitutionRecord[]
  onImportClick: () => void
  onExport: () => void
}

export function DirectoryPage({
  records,
  onImportClick,
  onExport,
}: DirectoryPageProps) {
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('全部来源')
  const normalizedQuery = query.trim().toLowerCase()
  const sources = useMemo(
    () => Array.from(new Set(records.flatMap((record) => record.source.split(' + ')))).sort(),
    [records],
  )
  const filtered = useMemo(
    () =>
      records.filter((record) => {
        const matchesSource = source === '全部来源' || record.source.includes(source)
        const haystack = [record.name, ...record.aliases, record.address, record.externalId, record.source]
          .join(' ')
          .toLowerCase()
        return matchesSource && (!normalizedQuery || haystack.includes(normalizedQuery))
      }),
    [normalizedQuery, records, source],
  )
  const mergedCount = records.filter((record) => record.mergedFrom?.length).length
  const aliasCount = records.reduce((total, record) => total + record.aliases.length, 0)

  return (
    <div className="page directory-page">
      <div className="directory-stats">
        <div className="directory-stat featured">
          <span className="directory-stat-icon"><Building2 size={18} /></span>
          <div>
            <strong>{records.length}</strong>
            <span>当前机构记录</span>
          </div>
          <small>已完成合并后实时更新</small>
        </div>
        <div className="directory-stat">
          <span className="directory-stat-icon"><Tags size={18} /></span>
          <div>
            <strong>{aliasCount}</strong>
            <span>有效别名</span>
          </div>
        </div>
        <div className="directory-stat">
          <span className="directory-stat-icon"><GitMerge size={18} /></span>
          <div>
            <strong>{mergedCount}</strong>
            <span>合并生成</span>
          </div>
        </div>
        <div className="directory-stat">
          <span className="directory-stat-icon"><DatabaseIcon /></span>
          <div>
            <strong>{sources.length}</strong>
            <span>数据来源</span>
          </div>
        </div>
      </div>

      <section className="directory-card card">
        <header className="directory-toolbar">
          <div>
            <div className="eyebrow">Canonical registry</div>
            <h2>统一机构名录</h2>
          </div>
          <div className="directory-actions">
            <button type="button" className="btn btn-sm" onClick={onExport}>
              <Download size={14} />
              导出 CSV
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onImportClick}>
              <Plus size={14} />
              导入名录
            </button>
          </div>
        </header>

        <div className="directory-filters">
          <label className="search-field">
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索名称、别名、地址或编号"
              aria-label="搜索机构"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="清空搜索">
                ×
              </button>
            )}
          </label>
          <select
            className="select-field"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            aria-label="按来源筛选"
          >
            <option>全部来源</option>
            {sources.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <span className="filter-result">
            显示 <b>{filtered.length}</b> / {records.length}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="directory-empty">
            <Search size={22} />
            <strong>没有找到匹配的机构</strong>
            <span>尝试缩短关键词或切换数据来源。</span>
          </div>
        ) : (
          <div className="directory-table-wrap">
            <table className="directory-table">
              <thead>
                <tr>
                  <th>机构名称 / 别名</th>
                  <th>地址</th>
                  <th>外部编号</th>
                  <th>数据来源</th>
                  <th>记录状态</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <div className="record-name">{record.name}</div>
                      {record.aliases.length > 0 && (
                        <div className="record-aliases">
                          {record.aliases.slice(0, 3).map((alias) => (
                            <span key={alias}>{alias}</span>
                          ))}
                          {record.aliases.length > 3 && <span>+{record.aliases.length - 3}</span>}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="table-address">{record.address || '—'}</span>
                    </td>
                    <td>
                      <code className="external-id">{record.externalId || '—'}</code>
                    </td>
                    <td>
                      <span className="source-tag">{record.source}</span>
                    </td>
                    <td>
                      {record.mergedFrom?.length ? (
                        <span className="status-pill merged">
                          <GitMerge size={11} />
                          已合并
                        </span>
                      ) : (
                        <span className="status-pill original">原始记录</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function DatabaseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
      <ellipse cx="12" cy="5" rx="7" ry="3" />
      <path d="M5 5v7c0 1.7 3.1 3 7 3s7-1.3 7-3V5" />
      <path d="M5 12v7c0 1.7 3.1 3 7 3s7-1.3 7-3v-7" />
    </svg>
  )
}

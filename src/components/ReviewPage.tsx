import { useEffect, useMemo, useState } from 'react'
import {
  CircleCheckBig,
  GitMerge,
  LockKeyhole,
  ScanSearch,
  Sparkles,
  XCircle,
} from 'lucide-react'
import type {
  CandidateDecision,
  CandidateStatus,
  DuplicateCandidate,
  InstitutionRecord,
  MergeChoices,
  MergeSnapshot,
  ScreeningOptions,
} from '../types'
import { CandidateQueue, type QueueItem } from './CandidateQueue'
import { CandidateDetail } from './CandidateDetail'
import { HandledDetail } from './HandledDetail'

interface ReviewPageProps {
  records: InstitutionRecord[]
  openCandidates: DuplicateCandidate[]
  decisions: Record<string, CandidateDecision>
  mergeSnapshots: Record<string, MergeSnapshot>
  options: ScreeningOptions
  selectedId: string | null
  lastScreenAt: Date
  onSelect: (id: string | null) => void
  onOptionsChange: (options: ScreeningOptions) => void
  onRescreen: () => void
  onReject: (candidate: DuplicateCandidate) => void
  onMerge: (candidate: DuplicateCandidate, choices: MergeChoices) => void
  onRestore: (candidateId: string) => void
  onUndoMerge: (candidateId: string) => void
}

function sourceLabel(left?: InstitutionRecord, right?: InstitutionRecord): string {
  if (!left || !right) return ''
  return left.source === right.source ? left.source : '跨来源'
}

export function ReviewPage({
  records,
  openCandidates,
  decisions,
  mergeSnapshots,
  options,
  selectedId,
  lastScreenAt,
  onSelect,
  onOptionsChange,
  onRescreen,
  onReject,
  onMerge,
  onRestore,
  onUndoMerge,
}: ReviewPageProps) {
  const [activeTab, setActiveTab] = useState<CandidateStatus>('pending')
  const [query, setQuery] = useState('')
  const recordMap = useMemo(() => new Map(records.map((record) => [record.id, record])), [records])
  const decisionList = useMemo(
    () =>
      Object.values(decisions).sort(
        (left, right) => new Date(right.decidedAt).getTime() - new Date(left.decidedAt).getTime(),
      ),
    [decisions],
  )
  const counts = useMemo(
    () => ({
      pending: openCandidates.length,
      rejected: decisionList.filter((decision) => decision.status === 'rejected').length,
      merged: decisionList.filter((decision) => decision.status === 'merged').length,
    }),
    [decisionList, openCandidates.length],
  )

  const items = useMemo<QueueItem[]>(() => {
    const normalizedQuery = query.trim().toLowerCase()
    if (activeTab === 'pending') {
      return openCandidates
        .map((candidate) => {
          const left = recordMap.get(candidate.leftId)
          const right = recordMap.get(candidate.rightId)
          return {
            id: candidate.id,
            status: 'pending' as const,
            leftName: left?.name ?? '已移除记录',
            rightName: right?.name ?? '已移除记录',
            score: candidate.score,
            signals: candidate.signals,
            sourceLabel: sourceLabel(left, right),
          }
        })
        .filter((item) => !normalizedQuery || `${item.leftName} ${item.rightName}`.toLowerCase().includes(normalizedQuery))
        .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))
    }

    return decisionList
      .filter((decision) => decision.status === activeTab)
      .filter(
        (decision) =>
          !normalizedQuery ||
          `${decision.leftName} ${decision.rightName}`.toLowerCase().includes(normalizedQuery),
      )
      .map((decision) => ({
        id: decision.candidateId,
        status: decision.status,
        leftName: decision.leftName,
        rightName: decision.rightName,
        score: undefined,
        signals: [],
        decidedAt: new Intl.DateTimeFormat('zh-CN', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(decision.decidedAt)),
      }))
  }, [activeTab, decisionList, openCandidates, query, recordMap])

  useEffect(() => {
    if (!selectedId && items.length > 0) onSelect(items[0].id)
    if (selectedId && !items.some((item) => item.id === selectedId) && items.length > 0) {
      onSelect(items[0].id)
    }
  }, [items, onSelect, selectedId])

  const activeCandidate = openCandidates.find((candidate) => candidate.id === selectedId)
  const activeDecision = selectedId ? decisions[selectedId] : undefined
  const left = activeCandidate ? recordMap.get(activeCandidate.leftId) : undefined
  const right = activeCandidate ? recordMap.get(activeCandidate.rightId) : undefined
  const activeSnapshot = activeDecision ? mergeSnapshots[activeDecision.candidateId] : undefined
  const mergedRecord = activeSnapshot ? recordMap.get(activeSnapshot.mergedId) : undefined
  const highConfidence = openCandidates.filter((candidate) => candidate.score >= 80).length
  const rejectedCount = counts.rejected
  const mergedCount = counts.merged

  const lastScreenLabel = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(lastScreenAt)

  return (
    <div className="page review-page">
      <div className="review-stats">
        <div className="review-stat primary">
          <div className="review-stat-icon"><ScanSearch size={18} /></div>
          <div>
            <span>待审查候选</span>
            <strong>{counts.pending}</strong>
          </div>
          <small>{highConfidence} 组高置信</small>
        </div>
        <div className="review-stat">
          <div className="review-stat-icon green"><CircleCheckBig size={18} /></div>
          <div>
            <span>已合并</span>
            <strong>{mergedCount}</strong>
          </div>
          <small>人工确认</small>
        </div>
        <div className="review-stat">
          <div className="review-stat-icon red"><XCircle size={18} /></div>
          <div>
            <span>已拒绝</span>
            <strong>{rejectedCount}</strong>
          </div>
          <small>持续排除</small>
        </div>
        <div className="review-stat rules-stat">
          <div className="review-stat-icon amber"><Sparkles size={18} /></div>
          <div>
            <span>归一规则</span>
            <strong>4<span className="stat-unit">组</span></strong>
          </div>
          <small>简繁 / 全半角 / 简称 / 换序</small>
        </div>
      </div>

      <div className="local-safety-bar">
        <LockKeyhole size={13} />
        <span>安全边界：不会自动合并任何记录，所有写入均需人工确认。</span>
        <em>上次筛选 {lastScreenLabel}</em>
      </div>

      <div className="review-layout">
        <CandidateQueue
          items={items}
          activeTab={activeTab}
          counts={counts}
          selectedId={selectedId}
          query={query}
          minScore={options.minScore}
          lastScreenAt={lastScreenLabel}
          onTabChange={setActiveTab}
          onSelect={onSelect}
          onQueryChange={setQuery}
          onMinScoreChange={(minScore) => onOptionsChange({ ...options, minScore })}
          onRescreen={onRescreen}
        />

        <main className="review-detail-shell">
          {activeCandidate && left && right ? (
            <CandidateDetail
              candidate={activeCandidate}
              left={left}
              right={right}
              onReject={() => onReject(activeCandidate)}
              onMerge={(choices) => onMerge(activeCandidate, choices)}
            />
          ) : activeDecision ? (
            <HandledDetail
              decision={activeDecision}
              snapshot={activeSnapshot}
              mergedRecord={mergedRecord}
              onRestore={() => onRestore(activeDecision.candidateId)}
              onUndoMerge={() => onUndoMerge(activeDecision.candidateId)}
            />
          ) : (
            <div className="detail-empty">
              <div className="detail-empty-mark">
                <GitMerge size={26} />
              </div>
              <div className="eyebrow">Ready for review</div>
              <h2>选择一条候选开始比对</h2>
              <p>系统会展示名称、别名、地址与编号的命中依据，并为每个字段提供择优操作。</p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

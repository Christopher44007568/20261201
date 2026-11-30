import {
  CheckCircle2,
  ChevronRight,
  GitMerge,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import type { CandidateStatus, MatchSignal } from '../types'

export interface QueueItem {
  id: string
  status: CandidateStatus
  leftName: string
  rightName: string
  score?: number
  signals: MatchSignal[]
  sourceLabel?: string
  decidedAt?: string
}

interface CandidateQueueProps {
  items: QueueItem[]
  activeTab: CandidateStatus
  counts: Record<CandidateStatus, number>
  selectedId: string | null
  query: string
  minScore: number
  lastScreenAt: string
  onTabChange: (tab: CandidateStatus) => void
  onSelect: (id: string) => void
  onQueryChange: (value: string) => void
  onMinScoreChange: (value: number) => void
  onRescreen: () => void
}

const tabs: Array<{ id: CandidateStatus; label: string }> = [
  { id: 'pending', label: '待审查' },
  { id: 'rejected', label: '已拒绝' },
  { id: 'merged', label: '已合并' },
]

function scoreClass(score: number): string {
  if (score >= 80) return 'high'
  if (score >= 62) return 'medium'
  return 'low'
}

export function CandidateQueue({
  items,
  activeTab,
  counts,
  selectedId,
  query,
  minScore,
  lastScreenAt,
  onTabChange,
  onSelect,
  onQueryChange,
  onMinScoreChange,
  onRescreen,
}: CandidateQueueProps) {
  return (
    <section className="candidate-queue card">
      <header className="queue-header">
        <div>
          <div className="eyebrow">Review queue</div>
          <h2>候选队列</h2>
        </div>
        <span className="queue-total">{counts.pending} 待处理</span>
      </header>

      <div className="queue-tabs" role="tablist" aria-label="候选状态">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : ''}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
            <span>{counts[tab.id]}</span>
          </button>
        ))}
      </div>

      <div className="queue-controls">
        <label className="queue-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="筛选机构名称"
            aria-label="筛选候选"
          />
        </label>
        <select
          className="min-score-select"
          value={minScore}
          onChange={(event) => onMinScoreChange(Number(event.target.value))}
          aria-label="最低匹配分"
          title="最低匹配分"
        >
          <option value={55}>≥ 55 分</option>
          <option value={70}>≥ 70 分</option>
          <option value={80}>≥ 80 分</option>
        </select>
        <button
          type="button"
          className="rescreen-button"
          onClick={onRescreen}
          title={`上次筛选：${lastScreenAt}`}
        >
          <RefreshCw size={14} />
          重筛
        </button>
      </div>

      <div className="queue-list">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`queue-item${selectedId === item.id ? ' selected' : ''} status-${item.status}`}
            onClick={() => onSelect(item.id)}
          >
            <div className="queue-item-top">
              <span className={`queue-score ${scoreClass(item.score ?? 0)}`}>
                {item.score !== undefined ? item.score : item.status === 'merged' ? '合' : '拒'}
              </span>
              <div className="queue-pair">
                <strong>{item.leftName}</strong>
                <span>
                  {item.status === 'pending' && '疑似重复'}
                  {item.status === 'rejected' && '已排除'}
                  {item.status === 'merged' && '已合并'}
                  <ChevronRight size={11} />
                  {item.rightName}
                </span>
              </div>
              <ChevronRight size={15} className="queue-chevron" />
            </div>
            {item.status === 'pending' ? (
              <div className="queue-reasons">
                {item.signals
                  .filter((signal) => signal.tone !== 'warning')
                  .slice(0, 2)
                  .map((signal) => (
                    <span key={signal.code}>{signal.label}</span>
                  ))}
                {item.sourceLabel && <em>{item.sourceLabel}</em>}
              </div>
            ) : (
              <div className={`queue-decision ${item.status}`}>
                {item.status === 'rejected' ? <XCircle size={12} /> : <GitMerge size={12} />}
                {item.status === 'rejected' ? '不会再次进入自动合并' : '字段择优后生成新记录'}
                {item.decidedAt && <span>{item.decidedAt}</span>}
              </div>
            )}
          </button>
        ))}

        {items.length === 0 && (
          <div className="queue-empty">
            {activeTab === 'pending' ? <CheckCircle2 size={24} /> : <ShieldCheck size={24} />}
            <strong>
              {activeTab === 'pending'
                ? query
                  ? '没有匹配的候选'
                  : '当前队列已清空'
                : activeTab === 'rejected'
                  ? '还没有拒绝记录'
                  : '还没有合并记录'}
            </strong>
            <span>
              {activeTab === 'pending'
                ? '调整最低分或导入更多数据后重新筛选。'
                : '处理候选后，决定会保存在这里。'}
            </span>
          </div>
        )}
      </div>

      <footer className="queue-footer">
        <ShieldCheck size={13} />
        拒绝决定已被锁定，重新筛选不会自动合并。
      </footer>
    </section>
  )
}

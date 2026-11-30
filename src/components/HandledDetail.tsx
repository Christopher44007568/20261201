import {
  ArrowLeft,
  CheckCircle2,
  GitMerge,
  Lock,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import type { CandidateDecision, InstitutionRecord, MergeSnapshot } from '../types'

interface HandledDetailProps {
  decision: CandidateDecision
  snapshot?: MergeSnapshot
  mergedRecord?: InstitutionRecord
  onRestore: () => void
  onUndoMerge: () => void
}

function formatDecisionTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function HandledDetail({
  decision,
  snapshot,
  mergedRecord,
  onRestore,
  onUndoMerge,
}: HandledDetailProps) {
  const rejected = decision.status === 'rejected'
  return (
    <section className={`handled-detail ${rejected ? 'rejected' : 'merged'}`}>
      <div className="handled-hero">
        <div className="handled-icon">
          {rejected ? <XCircle size={27} /> : <GitMerge size={27} />}
        </div>
        <div>
          <div className="eyebrow">{rejected ? 'Rejected candidate' : 'Merged record'}</div>
          <h2>{rejected ? '候选已拒绝' : '记录已合并'}</h2>
          <p>{formatDecisionTime(decision.decidedAt)} 完成审查</p>
        </div>
      </div>

      <div className="handled-pair">
        <div>
          <span className="record-letter">A</span>
          <strong>{decision.leftName}</strong>
        </div>
        <span className="handled-link">
          {rejected ? <Lock size={14} /> : <GitMerge size={14} />}
        </span>
        <div>
          <span className="record-letter b">B</span>
          <strong>{decision.rightName}</strong>
        </div>
      </div>

      {rejected ? (
        <div className="handled-note">
          <ShieldCheck size={18} />
          <div>
            <strong>排除决定已保存</strong>
            <p>
              重新筛选时，这一对候选会继续被排除，不会自动回到合并队列。只有手动恢复后才会重新参与审查。
            </p>
          </div>
        </div>
      ) : (
        <div className="handled-merge-card">
          <div className="merge-success-label">
            <CheckCircle2 size={15} />
            合并后的统一记录
          </div>
          <h3>{mergedRecord?.name ?? snapshot?.left.name ?? decision.leftName}</h3>
          <div className="handled-merge-fields">
            <div><span>地址</span><p>{mergedRecord?.address ?? '—'}</p></div>
            <div><span>外部编号</span><p>{mergedRecord?.externalId ?? '—'}</p></div>
            <div><span>合并来源</span><p>{mergedRecord?.source ?? '—'}</p></div>
          </div>
          {mergedRecord?.aliases && mergedRecord.aliases.length > 0 && (
            <div className="handled-alias-row">
              {mergedRecord.aliases.map((alias) => <span key={alias}>{alias}</span>)}
            </div>
          )}
        </div>
      )}

      <div className="handled-actions">
        {rejected ? (
          <button type="button" className="btn" onClick={onRestore}>
            <RotateCcw size={14} />
            恢复为待审查
          </button>
        ) : (
          <button type="button" className="btn" onClick={onUndoMerge}>
            <ArrowLeft size={14} />
            撤销合并
          </button>
        )}
      </div>
    </section>
  )
}

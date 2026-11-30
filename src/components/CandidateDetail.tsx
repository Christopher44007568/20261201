import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  GitMerge,
  MapPin,
  ShieldQuestion,
  Sparkles,
  X,
} from 'lucide-react'
import type {
  DuplicateCandidate,
  FieldChoice,
  InstitutionRecord,
  MergeChoices,
} from '../types'
import { buildMergedRecord, defaultMergeChoices, scoreLabel } from '../lib/matcher'
import { FieldComparison } from './FieldComparison'

interface CandidateDetailProps {
  candidate: DuplicateCandidate
  left: InstitutionRecord
  right: InstitutionRecord
  onReject: () => void
  onMerge: (choices: MergeChoices) => void
}

function RecordCard({
  marker,
  record,
  tone,
}: {
  marker: 'A' | 'B'
  record: InstitutionRecord
  tone: 'green' | 'amber'
}) {
  return (
    <article className={`compare-record ${tone}`}>
      <div className="compare-record-head">
        <span className="compare-marker">{marker}</span>
        <span className="source-tag">{record.source}</span>
      </div>
      <h3>{record.name}</h3>
      <div className="compare-meta">
        <span><MapPin size={12} />{record.address || '地址未填写'}</span>
        <span><ShieldQuestion size={12} />{record.externalId || '无外部编号'}</span>
      </div>
      <div className="compare-aliases">
        {record.aliases.length > 0 ? (
          record.aliases.map((alias) => <span key={alias}>{alias}</span>)
        ) : (
          <em>无别名</em>
        )}
      </div>
    </article>
  )
}

export function CandidateDetail({
  candidate,
  left,
  right,
  onReject,
  onMerge,
}: CandidateDetailProps) {
  const [choices, setChoices] = useState<MergeChoices>(() => defaultMergeChoices(left, right))
  const preview = useMemo(
    () => buildMergedRecord(left, right, choices, 'preview'),
    [choices, left, right],
  )

  useEffect(() => {
    setChoices(defaultMergeChoices(left, right))
  }, [candidate.id, left, right])

  const updateChoice = (field: keyof MergeChoices, choice: FieldChoice) => {
    setChoices((current) => ({ ...current, [field]: choice }))
  }

  const hasExternalConflict =
    left.externalId &&
    right.externalId &&
    left.externalId.replace(/\W/g, '').toUpperCase() !==
      right.externalId.replace(/\W/g, '').toUpperCase()

  return (
    <section className="candidate-detail">
      <header className="detail-heading">
        <div className="detail-heading-main">
          <div
            className="match-score"
            style={{ '--score-angle': `${candidate.score * 3.6}deg` } as React.CSSProperties}
          >
            <div>
              <strong>{candidate.score}</strong>
              <span>/ 99</span>
            </div>
          </div>
          <div>
            <div className="eyebrow">Candidate match</div>
            <h2>{scoreLabel(candidate.score)}重复候选</h2>
            <p>
              命中 {candidate.signals.filter((signal) => signal.points > 0).length} 项规则
              <span className="dot-separator">·</span>
              地址片段 {candidate.addressTokenCount || '—'} 项
              <span className="dot-separator">·</span>
              编号 {candidate.id.slice(-6).toUpperCase()}
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-danger btn-sm" onClick={onReject}>
          <X size={14} />
          拒绝候选
        </button>
      </header>

      <div className="detail-scroll">
        <section className="evidence-panel card">
          <div className="section-title-row">
            <div>
              <div className="eyebrow">Why matched</div>
              <h3>匹配原因</h3>
            </div>
            <span className="evidence-caption">
              <Sparkles size={13} />
              可解释的规则评分
            </span>
          </div>
          <div className="signal-list">
            {candidate.signals.map((signal, index) => (
              <div
                key={`${signal.code}-${index}`}
                className={`signal-item ${signal.tone}`}
              >
                {signal.tone === 'warning' ? (
                  <AlertTriangle size={16} />
                ) : signal.tone === 'neutral' ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Check size={16} />
                )}
                <div>
                  <strong>{signal.label}</strong>
                  <span>{signal.detail}</span>
                </div>
                <b className={signal.points < 0 ? 'negative' : ''}>
                  {signal.points > 0 ? '+' : ''}
                  {signal.points}
                </b>
              </div>
            ))}
          </div>
        </section>

        <div className="record-compare">
          <RecordCard marker="A" record={left} tone="green" />
          <div className="record-compare-divider">
            <ArrowRight size={16} />
            <span>疑似同一机构</span>
          </div>
          <RecordCard marker="B" record={right} tone="amber" />
        </div>

        <section className="comparison-panel card">
          <div className="section-title-row">
            <div>
              <div className="eyebrow">Field by field</div>
              <h3>并排对比与字段择优</h3>
              <p>逐项选择保留哪条记录的值，别名与编号可合并保存。</p>
            </div>
            <span className="step-chip">02 / 择优</span>
          </div>
          <FieldComparison
            left={left}
            right={right}
            choices={choices}
            onChange={updateChoice}
          />
        </section>

        <section className="merge-preview">
          <div className="merge-preview-header">
            <div>
              <div className="eyebrow">Merge preview</div>
              <h3>合并后记录预览</h3>
              <p>确认后两条记录将合并为一条，原记录编号会保留在合并来源中。</p>
            </div>
            <span className="merge-result-count">2 → 1</span>
          </div>
          <div className="merge-preview-body">
            <div className="preview-record">
              <div className="preview-record-head">
                <span className="preview-badge"><GitMerge size={13} /> 合并结果</span>
                <span>{preview.source}</span>
              </div>
              <h3>{preview.name}</h3>
              <div className="preview-fields">
                <div>
                  <span>别名</span>
                  <p>{preview.aliases.length ? preview.aliases.join(' · ') : '无'}</p>
                </div>
                <div>
                  <span>地址</span>
                  <p>{preview.address || '未填写'}</p>
                </div>
                <div>
                  <span>外部编号</span>
                  <p>{preview.externalId || '未填写'}</p>
                </div>
              </div>
              <div className="preview-provenance">
                <CheckCircle2 size={13} />
                合并来源：A + B，共 {preview.mergedFrom?.length ?? 0} 条原始记录
              </div>
            </div>
            <div className="merge-confirm">
              {hasExternalConflict && choices.externalId !== 'union' && (
                <p className="merge-note warning">
                  <AlertTriangle size={14} />
                  两个外部编号不同。选择“合并”可同时保留，避免丢失来源标识。
                </p>
              )}
              <p className="merge-note">
                此操作只写入浏览器本地工作区，可在“已合并”中撤销。
              </p>
              <button
                type="button"
                className="btn btn-primary merge-button"
                onClick={() => onMerge(choices)}
              >
                <GitMerge size={16} />
                确认合并，保留 1 条
              </button>
            </div>
          </div>
        </section>
      </div>
    </section>
  )
}

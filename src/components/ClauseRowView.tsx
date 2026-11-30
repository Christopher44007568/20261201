import type { ClauseRow } from '../lib/threeway';
import { segmentChanged, type Decision } from '../lib/merge';
import { SegmentView } from './SegmentView';

interface Props {
  row: ClauseRow;
  decisions: Record<string, Decision>;
  onDecision: (segmentId: string, next: Decision) => void;
}

export function ClauseRowView({ row, decisions, onDecision }: Props) {
  const changed = row.segments.filter(segmentChanged);
  const unchangedCount = row.segments.length - changed.length;

  return (
    <section className="clause-row">
      <header className="clause-header">
        <h3>{row.label}</h3>
        <span className="clause-meta">
          {changed.length === 0
            ? '三方一致'
            : `${changed.length} 处差异`}
          {unchangedCount > 0 && changed.length > 0 ? ` · ${unchangedCount} 段一致` : ''}
        </span>
      </header>
      {changed.length === 0 ? (
        <p className="clause-unchanged">该条款三稿内容一致，无需处理。</p>
      ) : (
        changed.map((seg) => (
          <SegmentView
            key={seg.id}
            segment={seg}
            decision={
              decisions[seg.id] ?? {
                choice: 'base',
                manualText: '',
                rationale: '',
                updatedAt: '',
              }
            }
            onChange={(next) => onDecision(seg.id, next)}
          />
        ))
      )}
    </section>
  );
}

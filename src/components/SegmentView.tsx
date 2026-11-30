import type { Segment } from '../lib/threeway';
import { choiceLabel, isConflict, type Decision, type Choice } from '../lib/merge';

interface Props {
  segment: Segment;
  decision: Decision;
  onChange: (next: Decision) => void;
}

function statusLabel(status: Segment['a']['status']): string {
  switch (status) {
    case 'modified':
      return '修改';
    case 'deleted':
      return '删除';
    case 'added':
      return '新增';
    default:
      return '同基线';
  }
}

export function SegmentView({ segment, decision, onChange }: Props) {
  const conflict = isConflict(segment);
  const set = (patch: Partial<Decision>) =>
    onChange({ ...decision, ...patch, updatedAt: new Date().toISOString() });

  const choices: Choice[] = ['base', 'A', 'B', 'manual'];

  return (
    <div className={`segment ${conflict ? 'segment-conflict' : ''}`}>
      <div className="segment-grid">
        <div className="cell cell-base">
          <div className="cell-title">基线合同</div>
          <div className="cell-text">{segment.base ?? '（无对应内容）'}</div>
        </div>
        {(['a', 'b'] as const).map((k) => {
          const side = segment[k];
          return (
            <div key={k} className={`cell cell-${side.status}`}>
              <div className="cell-title">
                修改稿{k.toUpperCase()} · {statusLabel(side.status)}
              </div>
              <div className="cell-text">
                {side.status === 'same'
                  ? (segment.base ?? '（无对应内容）')
                  : side.status === 'deleted'
                    ? '（删除该段）'
                    : side.text}
              </div>
            </div>
          );
        })}
      </div>
      <div className="decision-bar">
        {conflict && <span className="badge badge-conflict">冲突</span>}
        <div className="choice-group">
          {choices.map((c) => (
            <label key={c} className={decision.choice === c ? 'choice active' : 'choice'}>
              <input
                type="radio"
                checked={decision.choice === c}
                onChange={() => set({ choice: c })}
              />
              {choiceLabel(c)}
            </label>
          ))}
        </div>
        <input
          className="rationale"
          placeholder="决定依据（必填，便于审计追溯）"
          value={decision.rationale}
          onChange={(e) => set({ rationale: e.target.value })}
        />
      </div>
      {decision.choice === 'manual' && (
        <textarea
          className="manual-text"
          placeholder="输入手动合并后的最终文本"
          value={decision.manualText}
          onChange={(e) => set({ manualText: e.target.value })}
        />
      )}
    </div>
  );
}

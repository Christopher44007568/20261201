import type { Action } from '../lib/reducer';
import type { AlignmentView } from '../lib/selectors';
import type { Paragraph, ReviewStatus } from '../types';
import { CheckRow } from './CheckRow';
import { StatusBadge } from './StatusBadge';

interface Props {
  selectedZh: Paragraph | null;
  selectedEn: Paragraph | null;
  currentView: AlignmentView | null;
  dispatch: React.Dispatch<Action>;
}

const STATUS_OPTIONS: ReviewStatus[] = ['pending', 'reviewed', 'ignored'];

export function AlignmentInspector({
  selectedZh,
  selectedEn,
  currentView,
  dispatch,
}: Props) {
  if (currentView) {
    const { alignment, checks, openIssues } = currentView;
    return (
      <section className="inspector">
        <header className="inspector-head">
          <h2>对齐审阅</h2>
          <StatusBadge status={alignment.status} />
        </header>
        <div className="inspector-body">
          <p className="issue-summary">
            {openIssues.length === 0
              ? '所有检查项均已处理。'
              : `还有 ${openIssues.length} 项未解决差异。`}
          </p>
          {checks.map((result) => (
            <CheckRow
              key={result.type}
              result={result}
              resolution={alignment.resolutions[result.type]}
              onResolve={(status) =>
                dispatch({
                  type: 'setResolution',
                  alignmentId: alignment.id,
                  checkType: result.type,
                  status,
                })
              }
            />
          ))}
          <label className="field">
            <span>对齐整体状态</span>
            <select
              value={alignment.status}
              onChange={(event) =>
                dispatch({
                  type: 'setAlignmentStatus',
                  alignmentId: alignment.id,
                  status: event.target.value as ReviewStatus,
                })
              }
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === 'pending'
                    ? '待审阅'
                    : status === 'reviewed'
                      ? '已确认'
                      : '已忽略'}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>审阅备注（仅保存在本机浏览器）</span>
            <textarea
              rows={3}
              value={alignment.note}
              onChange={(event) =>
                dispatch({
                  type: 'setNote',
                  alignmentId: alignment.id,
                  note: event.target.value,
                })
              }
            />
          </label>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => dispatch({ type: 'unlink', alignmentId: alignment.id })}
          >
            解除该对齐
          </button>
        </div>
      </section>
    );
  }

  const canLink = Boolean(selectedZh && selectedEn);
  return (
    <section className="inspector">
      <header className="inspector-head">
        <h2>建立对齐</h2>
      </header>
      <div className="inspector-body">
        <p className="hint">分别在左右两栏各点选一个段落，再点击下方按钮建立人工对齐。</p>
        <div className="selection-slot">
          <span>中文段落：</span>
          <span>{selectedZh ? `#${selectedZh.order + 1} 已选择` : '未选择'}</span>
        </div>
        <div className="selection-slot">
          <span>英文段落：</span>
          <span>{selectedEn ? `#${selectedEn.order + 1} 已选择` : '未选择'}</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canLink}
          onClick={() =>
            selectedZh &&
            selectedEn &&
            dispatch({ type: 'link', zhId: selectedZh.id, enId: selectedEn.id })
          }
        >
          建立对齐
        </button>
        {!canLink && <p className="hint">提示：已对齐的段落不能重复参与对齐。</p>}
      </div>
    </section>
  );
}

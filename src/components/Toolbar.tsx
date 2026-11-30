import type { Action } from '../lib/reducer';
import type { ReviewSummary } from '../lib/selectors';

interface Props {
  summary: ReviewSummary;
  dispatch: React.Dispatch<Action>;
  onLoadSamples: () => void;
  onExport: () => void;
}

export function Toolbar({ summary, dispatch, onLoadSamples, onExport }: Props) {
  return (
    <header className="toolbar">
      <div className="toolbar-brand">
        <h1>双语合同对齐审阅台</h1>
        <p>纯本地运行 · 数据仅保存在当前浏览器</p>
      </div>
      <div className="toolbar-stats">
        <span>段落 中 {summary.zhTotal} / 英 {summary.enTotal}</span>
        <span>已对齐 {summary.aligned}</span>
        <span>未对齐 中 {summary.zhUnaligned} / 英 {summary.enUnaligned}</span>
        <span className={summary.openIssues > 0 ? 'stat-warn' : ''}>
          未解决差异 {summary.openIssues}
        </span>
      </div>
      <div className="toolbar-actions">
        <button type="button" className="btn" onClick={onLoadSamples}>
          载入示例合同
        </button>
        <button type="button" className="btn btn-primary" onClick={onExport}>
          导出审阅报告
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            if (window.confirm('确认清空全部文档、对齐与审阅状态？此操作不可恢复。')) {
              dispatch({ type: 'resetAll' });
            }
          }}
        >
          清空
        </button>
      </div>
    </header>
  );
}

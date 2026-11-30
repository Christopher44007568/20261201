import {
  ArrowDownToLine,
  Check,
  History,
  Redo2,
  Undo2,
  X,
} from 'lucide-react';
import { formatClock, formatNumber, shortFingerprint } from '../lib/format';
import type { HistoryState } from '../types';

interface HistoryDrawerProps {
  open: boolean;
  history: HistoryState;
  busy: boolean;
  onClose: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

export function HistoryDrawer({
  open,
  history,
  busy,
  onClose,
  onUndo,
  onRedo,
}: HistoryDrawerProps) {
  if (!open) return null;
  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside
        className="history-drawer"
        onMouseDown={(event) => event.stopPropagation()}
        aria-label="事务历史"
      >
        <header className="drawer-header">
          <div>
            <span className="eyebrow">TRANSACTION LOG</span>
            <h2>事务历史</h2>
            <p>{formatNumber(history.entries.length)} 个可撤销事务 · 本地内存</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="关闭历史">
            <X size={20} />
          </button>
        </header>

        <div className="history-actions">
          <button className="button ghost" onClick={onUndo} disabled={!history.canUndo || busy}>
            <Undo2 size={15} />
            撤销{history.undoLabel ? `：${history.undoLabel}` : ''}
          </button>
          <button className="button ghost" onClick={onRedo} disabled={!history.canRedo || busy}>
            <Redo2 size={15} />
            重做
          </button>
        </div>

        <div className="history-note">
          <Check size={14} />
          撤销会恢复受影响字段、规则命中数与数据指纹
        </div>

        <div className="history-list">
          {history.entries.length === 0 && (
            <div className="history-empty">
              <History size={28} />
              <strong>尚无编辑事务</strong>
              <span>逐条修复或批量转换后，事务会出现在这里。</span>
            </div>
          )}
          {[...history.entries].reverse().map((entry) => {
            const applied = entry.id <= history.cursor;
            return (
              <div className={`history-entry ${applied ? '' : 'undone'}`} key={entry.id}>
                <div className="history-line" />
                <div className="history-dot">{applied ? <Check size={11} /> : ''}</div>
                <div className="history-entry-body">
                  <div className="history-entry-head">
                    <strong>{entry.label}</strong>
                    <span>{formatClock(entry.createdAt)}</span>
                  </div>
                  <p>{entry.detail}</p>
                  <div className="history-meta">
                    <span>{formatNumber(entry.affected)} 条受影响</span>
                    <code title="撤销后将恢复到此指纹">
                      <ArrowDownToLine size={11} />
                      {shortFingerprint(entry.beforeFingerprint)}
                    </code>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

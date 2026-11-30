import { useMemo, useState } from 'react';
import type { LogRecord, ResolveStatus } from '../types';
import { COMMON_ZONES } from '../lib/display';
import type { UndoEntry } from '../state/store';

interface Props {
  records: LogRecord[];
  selectedIds: string[];
  undoStack: UndoEntry[];
  onUndo: () => void;
  onSelectAll: (ids: string[]) => void;
  onClearSelection: () => void;
  onBatchCandidate: (
    ids: string[],
    candidateIndex: number,
    label: string,
    action: string,
  ) => void;
  onManualZone: (ids: string[], zone: string, label: string) => void;
}

const QUICK_FILTERS: { key: string; label: string; match: (r: LogRecord) => boolean }[] =
  [
    { key: 'ambiguous', label: '全部 DST 歧义', match: (r) => r.status === 'ambiguous' },
    { key: 'gap', label: '全部 DST 缺口', match: (r) => r.status === 'gap' },
    {
      key: 'unresolved',
      label: '全部无法推断',
      match: (r) => r.status === 'unresolved',
    },
    {
      key: 'abnormal',
      label: '全部待处理（歧义+缺口+无法推断）',
      match: (r) => r.status !== 'resolved',
    },
  ];

export function BatchBar({
  records,
  selectedIds,
  undoStack,
  onUndo,
  onSelectAll,
  onClearSelection,
  onBatchCandidate,
  onManualZone,
}: Props) {
  const [manualZone, setManualZone] = useState<string>(COMMON_ZONES[1] ?? 'Asia/Shanghai');
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selected = records.filter((r) => selectedSet.has(r.id));

  const selectedByStatus = selected.reduce<Record<ResolveStatus, number>>(
    (acc, r) => {
      acc[r.status] += 1;
      return acc;
    },
    { resolved: 0, ambiguous: 0, gap: 0, unresolved: 0 },
  );

  const withCandidates = selected.filter(
    (r) => r.status === 'ambiguous' || r.status === 'gap',
  );

  const runCandidateBatch = (candidateIndex: number, action: string) => {
    const ids = withCandidates
      .filter((r) => r.candidates[candidateIndex])
      .map((r) => r.id);
    if (ids.length === 0) return;
    onBatchCandidate(ids, candidateIndex, `批量${action}（${ids.length} 条）`, action);
  };

  const runManualZone = () => {
    const ids = selected.map((r) => r.id);
    if (ids.length === 0) return;
    onManualZone(ids, manualZone, `批量指定时区 ${manualZone}（${ids.length} 条）`);
  };

  const lastUndo = undoStack[undoStack.length - 1];

  return (
    <section className="batch-bar">
      <div className="batch-row">
        <span className="control-label">快速选择：</span>
        {QUICK_FILTERS.map((f) => (
          <button
            key={f.key}
            className="btn btn-small"
            onClick={() => onSelectAll(records.filter(f.match).map((r) => r.id))}
          >
            {f.label}
          </button>
        ))}
        <button className="btn btn-small" onClick={onClearSelection}>
          清除选择
        </button>
      </div>

      <div className="batch-row">
        <span className="control-label">
          已选 {selected.length} 条（歧义 {selectedByStatus.ambiguous} / 缺口{' '}
          {selectedByStatus.gap} / 无法推断 {selectedByStatus.unresolved} / 已归一{' '}
          {selectedByStatus.resolved}）
        </span>
        <button
          className="btn btn-small"
          disabled={withCandidates.length === 0}
          onClick={() => runCandidateBatch(0, '采用第一候选')}
        >
          批量采用第一候选
        </button>
        <button
          className="btn btn-small"
          disabled={withCandidates.length === 0}
          onClick={() => runCandidateBatch(1, '采用第二候选')}
        >
          批量采用第二候选
        </button>
        <select
          className="zone-select"
          value={manualZone}
          onChange={(e) => setManualZone(e.target.value)}
        >
          {COMMON_ZONES.filter((z) => z !== 'UTC').map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <button
          className="btn btn-small"
          disabled={selected.length === 0}
          onClick={runManualZone}
        >
          批量人工指定时区
        </button>
        <button
          className="btn btn-small btn-undo"
          disabled={undoStack.length === 0}
          onClick={onUndo}
        >
          撤销上一批修正{lastUndo ? `：${lastUndo.label}` : ''}
        </button>
      </div>
    </section>
  );
}

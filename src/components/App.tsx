import { useMemo, useReducer, useRef } from 'react';
import { initialState, reducer } from '../state/store';
import { importFile, importFromUrl } from '../lib/importFile';
import { Toolbar } from './Toolbar';
import { StatsBar } from './StatsBar';
import { RecordTable } from './RecordTable';
import { DetailPanel } from './DetailPanel';
import { BatchBar } from './BatchBar';
import { useState } from 'react';
import type { LogRecord } from '../types';

const SAMPLE_FILES: { url: string; name: string }[] = [
  { url: '/samples/eu-sensors.csv', name: 'eu-sensors.csv' },
  { url: '/samples/us-sensors.ndjson', name: 'us-sensors.ndjson' },
  { url: '/samples/asia-sensors.csv', name: 'asia-sensors.csv' },
];

export function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const results = [];
      for (const file of Array.from(files)) {
        results.push(await importFile(file));
      }
      dispatch({
        type: 'import',
        sources: results.map((r) => r.source),
        records: results.flatMap((r) => r.records),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const loadSamples = async () => {
    setBusy(true);
    setError(null);
    try {
      const results = await Promise.all(
        SAMPLE_FILES.map((s) => importFromUrl(s.url, s.name)),
      );
      dispatch({
        type: 'import',
        sources: results.map((r) => r.source),
        records: results.flatMap((r) => r.records),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const visibleRecords = useMemo(() => {
    if (state.statusFilter === 'all') return state.records;
    return state.records.filter((r) => r.status === state.statusFilter);
  }, [state.records, state.statusFilter]);

  const detailRecord: LogRecord | null =
    state.records.find((r) => r.id === detailId) ?? null;

  return (
    <div className="app">
      <header className="app-header">
        <h1>事件日志时间标准化台</h1>
        <p className="subtitle">
          纯浏览器本地处理 · CSV / NDJSON · 多时区推断 · DST 歧义不自动改写 ·
          批量修正可整体撤销
        </p>
      </header>

      <Toolbar
        busy={busy}
        fileInputRef={fileInputRef}
        onFiles={handleFiles}
        onLoadSamples={loadSamples}
        onReset={() => dispatch({ type: 'reset' })}
        hasData={state.records.length > 0}
      />

      {error && (
        <div className="error-banner" role="alert">
          {error}
          <button onClick={() => setError(null)}>关闭</button>
        </div>
      )}

      {state.records.length > 0 && (
        <>
          <StatsBar
            records={state.records}
            sources={state.sources}
            displayMode={state.displayMode}
            customZone={state.customZone}
            statusFilter={state.statusFilter}
            onDisplay={(mode, zone) =>
              dispatch({ type: 'set-display', mode, customZone: zone })
            }
            onFilter={(status) => dispatch({ type: 'set-filter', status })}
          />
          <BatchBar
            records={state.records}
            selectedIds={state.selectedIds}
            undoStack={state.undoStack}
            onUndo={() => dispatch({ type: 'undo' })}
            onSelectAll={(ids) => dispatch({ type: 'select-all', ids })}
            onClearSelection={() => dispatch({ type: 'clear-selection' })}
            onBatchCandidate={(ids, candidateIndex, label, action) =>
              dispatch({
                type: 'batch-candidate',
                ids,
                candidateIndex,
                label,
                action,
              })
            }
            onManualZone={(ids, zone, label) =>
              dispatch({ type: 'manual-zone', ids, zone, label })
            }
          />
          <RecordTable
            records={visibleRecords}
            allRecordsCount={state.records.length}
            displayMode={state.displayMode}
            customZone={state.customZone}
            selectedIds={state.selectedIds}
            onToggle={(id) => dispatch({ type: 'toggle-select', id })}
            onOpenDetail={setDetailId}
          />
        </>
      )}

      {state.records.length === 0 && !busy && (
        <div className="empty-state">
          <h2>尚未导入数据</h2>
          <p>
            点击上方按钮选择本地 CSV / NDJSON 文件，或一键加载内置示例
            （覆盖欧洲/美国/亚洲三个时区、两次 DST 切换边界）。
          </p>
          <p className="privacy-note">
            所有解析均在当前浏览器内完成，不连接后端、模型 API、云存储或平台账号。
          </p>
        </div>
      )}

      {detailRecord && (
        <DetailPanel
          record={detailRecord}
          displayMode={state.displayMode}
          customZone={state.customZone}
          onClose={() => setDetailId(null)}
          onPickCandidate={(id, candidateIndex) => {
            dispatch({
              type: 'batch-candidate',
              ids: [id],
              candidateIndex,
              label: `单条采用候选 ${candidateIndex + 1}（${detailRecord.eventId}）`,
              action: '单条候选修正',
            });
          }}
          onManualZone={(id, zone) => {
            dispatch({
              type: 'manual-zone',
              ids: [id],
              zone,
              label: `单条指定时区 ${zone}（${detailRecord.eventId}）`,
            });
          }}
        />
      )}
    </div>
  );
}

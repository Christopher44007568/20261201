import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CircleDot,
  CloudOff,
  Database,
  History,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Undo2,
  X,
} from 'lucide-react';
import { BulkDialog } from './components/BulkDialog';
import { DataTable } from './components/DataTable';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ImportDialog } from './components/ImportDialog';
import { Inspector } from './components/Inspector';
import { RuleRail } from './components/RuleRail';
import { useLongTasks } from './hooks/useLongTasks';
import { useRepairWorker } from './hooks/useRepairWorker';
import { formatDuration, formatNumber, splitTimestamp } from './lib/format';
import {
  EMPTY_FILTER,
  RULE_META,
  type AppSnapshot,
  type BulkRequest,
  type FilterState,
  type ObservationRecord,
  type RecordUpdate,
  type RuleCode,
} from './types';

let autoBootStarted = false;

function FilterChip({
  rule,
  onRemove,
}: {
  rule: RuleCode;
  onRemove: () => void;
}) {
  const meta = RULE_META[rule];
  return (
    <span
      className="filter-chip"
      style={{ '--flag-color': meta.color } as React.CSSProperties}
    >
      <i />
      {meta.label}
      <button onClick={onRemove} aria-label={`移除 ${meta.label} 筛选`}>
        <X size={12} />
      </button>
    </span>
  );
}

export default function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER);
  const [page, setPage] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [bulkRule, setBulkRule] = useState<RuleCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [querying, setQuerying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filterRef = useRef(filter);
  const pageRef = useRef(page);
  const queryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const querySeq = useRef(0);
  const longTasks = useLongTasks();
  filterRef.current = filter;
  pageRef.current = page;

  const onSnapshot = useCallback((next: AppSnapshot) => {
    setSnapshot(next);
    setFilter(next.filter);
    setPage(next.page.page);
  }, []);

  const {
    requestSnapshot,
    progress,
    workerError,
    clearWorkerError,
  } = useRepairWorker(onSnapshot);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 4200);
  }, []);

  const runQuery = useCallback(
    async (nextFilter: FilterState, nextPage: number) => {
      const seq = ++querySeq.current;
      setQuerying(true);
      try {
        const response = await requestSnapshot({
          type: 'query',
          filter: nextFilter,
          page: nextPage,
        });
        if (seq !== querySeq.current) return;
        setSnapshot(response.snapshot);
        setPage(response.snapshot.page.page);
      } catch (cause) {
        if (seq === querySeq.current) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      } finally {
        if (seq === querySeq.current) setQuerying(false);
      }
    },
    [requestSnapshot],
  );

  const scheduleQuery = useCallback(
    (nextFilter: FilterState, nextPage: number, immediate = false) => {
      if (queryTimer.current) clearTimeout(queryTimer.current);
      queryTimer.current = setTimeout(
        () => void runQuery(nextFilter, nextPage),
        immediate ? 0 : 180,
      );
    },
    [runQuery],
  );

  const commitFilter = useCallback(
    (patch: Partial<FilterState>) => {
      const next = { ...filterRef.current, ...patch };
      setFilter(next);
      setPage(0);
      setSelectedId(null);
      scheduleQuery(next, 0);
    },
    [scheduleQuery],
  );

  const execute = useCallback(
    async (
      request: Parameters<typeof requestSnapshot>[0],
      options: { closeImport?: boolean; closeBulk?: boolean; message?: string } = {},
    ) => {
      setBusy(true);
      setError(null);
      try {
        const response = await requestSnapshot(request);
        setPage(response.snapshot.page.page);
        setSelectedId(null);
        setHistoryOpen(false);
        if (options.closeImport) setImportOpen(false);
        if (options.closeBulk) setBulkRule(null);
        if (options.message) showNotice(options.message);
        else if (response.notice) showNotice(response.notice);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setBusy(false);
      }
    },
    [requestSnapshot, showNotice],
  );

  const loadSample = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await requestSnapshot({ type: 'sample' });
      setImportOpen(false);
      setPage(response.snapshot.page.page);
      setSelectedId(null);
      showNotice('演示数据已导入；可尝试规则筛选与批量修复');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }, [requestSnapshot, showNotice]);

  useEffect(() => {
    if (autoBootStarted) return;
    autoBootStarted = true;
    void loadSample();
  }, [loadSample]);

  useEffect(() => {
    if (workerError) {
      setError(workerError);
      clearWorkerError();
    }
  }, [workerError, clearWorkerError]);

  const selectedRecord: ObservationRecord | null = useMemo(() => {
    if (!snapshot || selectedId === null) return null;
    return snapshot.page.records.find((record) => record.id === selectedId) ?? null;
  }, [snapshot, selectedId]);

  const totalPages = snapshot
    ? Math.max(1, Math.ceil(snapshot.page.total / snapshot.page.pageSize))
    : 1;
  const rangeStart = snapshot && snapshot.page.total > 0
    ? snapshot.page.page * snapshot.page.pageSize + 1
    : 0;
  const rangeEnd = snapshot
    ? Math.min(snapshot.page.total, (snapshot.page.page + 1) * snapshot.page.pageSize)
    : 0;

  const toggleRule = (rule: RuleCode) => {
    const rules = filter.rules.includes(rule)
      ? filter.rules.filter((item) => item !== rule)
      : [...filter.rules, rule];
    commitFilter({ rules });
  };

  const goToPage = (nextPage: number) => {
    const safePage = Math.max(0, Math.min(totalPages - 1, nextPage));
    setPage(safePage);
    setSelectedId(null);
    scheduleQuery(filterRef.current, safePage, true);
  };

  const applySearch = (value: string) => {
    setSearchText(value);
    commitFilter({ search: value });
  };

  const resetFilters = () => {
    setSearchText('');
    setFilter(EMPTY_FILTER);
    setPage(0);
    setSelectedId(null);
    scheduleQuery(EMPTY_FILTER, 0);
  };

  const importObservations = (csv: File, calibration: File | null) => {
    void execute(
      { type: 'import', csv, calibration },
      { closeImport: true, message: 'CSV 与校准参数已归并，可以开始校验修复' },
    );
  };

  const runBenchmark = () => {
    void execute(
      { type: 'demo', sizeMb: 200 },
      { closeImport: true, message: '200MB 合成数据已完成导入与归并' },
    );
  };

  const saveRecord = (update: RecordUpdate) => {
    setSelectedId(null);
    void execute(
      { type: 'update-record', update },
      { message: '逐条修复已提交，可在事务历史中撤销' },
    );
  };

  const applyBulk = (request: BulkRequest) => {
    void execute(
      { type: 'bulk', request },
      { closeBulk: true, message: '批量转换已提交为一个可撤销事务' },
    );
  };

  const undo = () => {
    void execute({ type: 'undo' }, { message: '已撤销上一个事务' });
  };

  const redo = () => {
    void execute({ type: 'redo' }, { message: '已重做下一个事务' });
  };

  const summary = snapshot?.summary;
  const visibleFlags = filter.rules;
  const notReady = !snapshot;

  return (
    <div className={`app-shell ${busy ? 'is-busy' : ''}`}>
      {busy && <div className="top-progress"><span /></div>}
      <header className="app-topbar">
        <div className="brand">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <div>
            <strong>FIELDNOTE</strong>
            <span>观测数据修补台</span>
          </div>
        </div>

        <div className="local-status">
          <span>
            <CloudOff size={13} /> 浏览器本地
          </span>
          <i />
          <span>
            <ShieldCheck size={13} /> 零上传
          </span>
          <i />
          <span className="mono">WORKER / FNV-1A</span>
        </div>

        <div className="top-actions">
          <button
            className="icon-button"
            title={snapshot?.history.undoLabel ? `撤销：${snapshot.history.undoLabel}` : '无可撤销事务'}
            onClick={undo}
            disabled={!snapshot?.history.canUndo || busy}
          >
            <Undo2 size={18} />
          </button>
          <button className="history-button" onClick={() => setHistoryOpen(true)} disabled={notReady}>
            <History size={16} />
            事务
            <span>{snapshot?.history.cursor ?? 0}</span>
          </button>
          <button className="button primary import-button" onClick={() => setImportOpen(true)}>
            <Plus size={16} />
            导入数据
          </button>
        </div>
      </header>

      <div className="app-body">
        {summary ? (
          <RuleRail
            summary={summary}
            filter={filter}
            onToggleRule={toggleRule}
            onBulk={setBulkRule}
            onOnlyFlagged={(onlyFlagged) => commitFilter({ onlyFlagged })}
            onUnit={(unit) => commitFilter({ unit })}
            onClearRules={resetFilters}
          />
        ) : (
          <aside className="rule-rail loading-rail">
            <LoaderCircle className="spin" size={22} />
            <span>初始化本地数据引擎</span>
          </aside>
        )}

        <main className="workspace">
          <div className="workspace-heading">
            <div>
              <div className="eyebrow">OBSERVATION RECONCILIATION</div>
              <h1>观测数据修补</h1>
              <p>
                按站点、设备和时间归并采样，修复后的事务可逐笔回放。
              </p>
            </div>
            <div className="metric-row">
              <div className="metric">
                <span>归并记录</span>
                <strong>{summary ? formatNumber(summary.recordCount) : '—'}</strong>
                <small>{summary ? `${formatNumber(summary.readingCount)} 条读数` : '等待导入'}</small>
              </div>
              <div className="metric accent">
                <span>异常命中</span>
                <strong>{summary ? formatNumber(summary.flaggedCount) : '—'}</strong>
                <small>
                  {summary && summary.recordCount
                    ? `${((summary.flaggedCount / summary.recordCount) * 100).toFixed(1)}% 记录`
                    : '规则评估中'}
                </small>
              </div>
              <div className="metric">
                <span>导入耗时</span>
                <strong>{summary ? formatDuration(summary.importMs) : '—'}</strong>
                <small>Worker 内完成</small>
              </div>
              <div className="metric fingerprint-metric">
                <span>数据指纹</span>
                <strong className="mono">
                  {summary ? summary.fingerprint.split(':')[0].replace('fnv1a-', '') : '—'}
                </strong>
                <small>{summary ? `${formatNumber(summary.readingCount)} 读数校验` : 'FNV-1A'}</small>
              </div>
            </div>
          </div>

          <section className="data-panel">
            <div className="data-toolbar">
              <div className="search-box">
                <Search size={16} />
                <input
                  value={searchText}
                  onChange={(event) => applySearch(event.target.value)}
                  placeholder="搜索站点、设备、时间或参数"
                  aria-label="搜索记录"
                />
                {searchText && (
                  <button onClick={() => applySearch('')} aria-label="清除搜索">
                    <X size={14} />
                  </button>
                )}
                <kbd>⌘ K</kbd>
              </div>
              <button
                className={`toolbar-toggle ${filter.onlyFlagged ? 'active' : ''}`}
                onClick={() => commitFilter({ onlyFlagged: !filter.onlyFlagged })}
              >
                <CircleDot size={15} />
                仅异常
              </button>
              <button
                className="toolbar-toggle"
                onClick={() => void scheduleQuery(filterRef.current, pageRef.current, true)}
                title="刷新当前页"
              >
                <RefreshCw size={14} className={querying ? 'spin' : ''} />
              </button>
              <div className="toolbar-spacer" />
              <span className="result-count">
                {snapshot ? formatNumber(snapshot.page.total) : 0}
                <small> / {summary ? formatNumber(summary.recordCount) : 0} 记录</small>
              </span>
              <span className="engine-pill">
                <Database size={13} />
                {(summary?.sourceBytes ?? 0) > 20 * 1024 * 1024 ? '大文件模式' : '内存索引'}
              </span>
            </div>

            {(visibleFlags.length > 0 || filter.unit || filter.onlyFlagged || searchText) && (
              <div className="active-filters">
                <span>当前筛选</span>
                {visibleFlags.map((rule) => (
                  <FilterChip key={rule} rule={rule} onRemove={() => toggleRule(rule)} />
                ))}
                {filter.unit && (
                  <span className="filter-chip neutral">
                    单位 {filter.unit}
                    <button onClick={() => commitFilter({ unit: '' })}>
                      <X size={12} />
                    </button>
                  </span>
                )}
                {filter.onlyFlagged && (
                  <span className="filter-chip neutral">
                    仅异常
                    <button onClick={() => commitFilter({ onlyFlagged: false })}>
                      <X size={12} />
                    </button>
                  </span>
                )}
                {searchText && (
                  <span className="filter-chip neutral">
                    “{searchText}”
                    <button onClick={() => applySearch('')}>
                      <X size={12} />
                    </button>
                  </span>
                )}
                <button className="clear-filters" onClick={resetFilters}>
                  清除全部
                </button>
              </div>
            )}

            <div className="table-shell">
              {snapshot ? (
                <DataTable
                  records={snapshot.page.records}
                  selectedId={selectedId}
                  onSelect={(record) => setSelectedId(record.id)}
                />
              ) : (
                <div className="table-loading">
                  <LoaderCircle size={24} className="spin" />
                  <strong>正在载入本地演示数据</strong>
                  <span>所有解析与归并均在 Worker 中进行</span>
                </div>
              )}
              {querying && <div className="query-shimmer" />}
            </div>

            <footer className="table-footer">
              <span>
                显示 {formatNumber(rangeStart)}–{formatNumber(rangeEnd)}，共{' '}
                {formatNumber(snapshot?.page.total ?? 0)} 条
              </span>
              <div className="pagination">
                <button onClick={() => goToPage(page - 1)} disabled={page <= 0}>
                  <ArrowLeft size={15} />
                </button>
                <span>
                  第 <b>{page + 1}</b> / {formatNumber(totalPages)} 页
                  <ChevronDown size={12} />
                </span>
                <button onClick={() => goToPage(page + 1)} disabled={page >= totalPages - 1}>
                  <ArrowRight size={15} />
                </button>
              </div>
            </footer>
          </section>
        </main>
      </div>

      <footer className="status-bar">
        <div>
          <span className="status-dot" />
          LOCAL ENGINE
          <span className="status-sep" />
          {progress?.message ?? '就绪'}
        </div>
        <div>
          {summary?.importedAt && (
            <>
              导入于 {splitTimestamp(new Date(summary.importedAt).toISOString()).time}
              <span className="status-sep" />
            </>
          )}
          <span
            className={`long-task-status ${
              longTasks.supported && longTasks.count === 0 ? 'is-good' : ''
            }`}
            title={
              longTasks.supported
                ? `记录到 ${longTasks.count} 个超过 50ms 的主线程长任务`
                : '当前浏览器不支持 Long Tasks API'
            }
          >
            <Activity size={12} />
            {longTasks.supported
              ? `主线程长任务 ${longTasks.count} · 峰值 ${
                  longTasks.count ? `${longTasks.longest}ms` : '<50ms'
                }`
              : '长任务监测不可用'}
          </span>
          <span className="status-sep" />
          历史 {snapshot?.history.cursor ?? 0}/{snapshot?.history.entries.length ?? 0}
        </div>
      </footer>

      {notice && (
        <div className="toast toast-success">
          <ShieldCheck size={16} />
          <span>{notice}</span>
          <button onClick={() => setNotice(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="toast toast-error">
          <span>
            <strong>操作失败</strong>
            {error}
          </span>
          <button onClick={() => setError(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <ImportDialog
        open={importOpen}
        busy={busy}
        progress={progress}
        onClose={() => !busy && setImportOpen(false)}
        onImport={importObservations}
        onSample={() => void loadSample()}
        onBenchmark={runBenchmark}
      />

      {selectedRecord && (
        <Inspector
          key={selectedRecord.id}
          record={selectedRecord}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onSave={saveRecord}
        />
      )}

      <BulkDialog
        rule={bulkRule}
        ruleCount={bulkRule && summary ? summary.ruleCounts[bulkRule] : 0}
        filteredCount={snapshot?.page.total ?? 0}
        busy={busy}
        onClose={() => !busy && setBulkRule(null)}
        onApply={applyBulk}
      />

      {snapshot && (
        <HistoryDrawer
          open={historyOpen}
          history={snapshot.history}
          busy={busy}
          onClose={() => setHistoryOpen(false)}
          onUndo={undo}
          onRedo={redo}
        />
      )}
    </div>
  );
}

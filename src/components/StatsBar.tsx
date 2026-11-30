import type { ImportSource, LogRecord, ResolveStatus } from '../types';
import type { DisplayZoneMode } from '../state/store';
import { COMMON_ZONES } from '../lib/display';

interface Props {
  records: LogRecord[];
  sources: ImportSource[];
  displayMode: DisplayZoneMode;
  customZone: string;
  statusFilter: ResolveStatus | 'all';
  onDisplay: (mode: DisplayZoneMode, customZone?: string) => void;
  onFilter: (status: ResolveStatus | 'all') => void;
}

const STATUS_LABELS: Record<ResolveStatus, string> = {
  resolved: '已归一',
  ambiguous: 'DST 歧义',
  gap: 'DST 缺口',
  unresolved: '无法推断',
};

const FILTERS: (ResolveStatus | 'all')[] = [
  'all',
  'resolved',
  'ambiguous',
  'gap',
  'unresolved',
];

export function StatsBar({
  records,
  sources,
  displayMode,
  customZone,
  statusFilter,
  onDisplay,
  onFilter,
}: Props) {
  const counts = records.reduce<Record<ResolveStatus, number>>(
    (acc, r) => {
      acc[r.status] += 1;
      return acc;
    },
    { resolved: 0, ambiguous: 0, gap: 0, unresolved: 0 },
  );

  return (
    <section className="stats-bar">
      <div className="stats-row">
        <span className="stat-chip">总记录 {records.length}</span>
        {(Object.keys(STATUS_LABELS) as ResolveStatus[]).map((status) => (
          <span key={status} className={`stat-chip status-${status}`}>
            {STATUS_LABELS[status]} {counts[status]}
          </span>
        ))}
        <span className="stat-chip stat-source">
          数据源 {sources.length} 个：
          {sources.map((s) => s.name).join('、')}
        </span>
      </div>

      <div className="control-row">
        <div className="control-group" role="group" aria-label="展示时区">
          <span className="control-label">绝对时间展示：</span>
          <button
            className={displayMode === 'utc' ? 'btn btn-small active' : 'btn btn-small'}
            onClick={() => onDisplay('utc')}
          >
            UTC
          </button>
          <button
            className={displayMode === 'source' ? 'btn btn-small active' : 'btn btn-small'}
            onClick={() => onDisplay('source')}
          >
            记录源时区
          </button>
          <button
            className={displayMode === 'custom' ? 'btn btn-small active' : 'btn btn-small'}
            onClick={() => onDisplay('custom')}
          >
            自定义时区
          </button>
          {displayMode === 'custom' && (
            <select
              className="zone-select"
              value={customZone}
              onChange={(e) => onDisplay('custom', e.target.value)}
            >
              {COMMON_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="control-group" role="group" aria-label="状态过滤">
          <span className="control-label">筛选：</span>
          {FILTERS.map((f) => (
            <button
              key={f}
              className={statusFilter === f ? 'btn btn-small active' : 'btn btn-small'}
              onClick={() => onFilter(f)}
            >
              {f === 'all' ? '全部' : STATUS_LABELS[f]}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

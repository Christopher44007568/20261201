import type { LogRecord } from '../types';
import type { DisplayZoneMode } from '../state/store';
import { formatRecordTime } from '../lib/display';
import { formatOffset } from '../lib/timeEngine';

interface Props {
  records: LogRecord[];
  allRecordsCount: number;
  displayMode: DisplayZoneMode;
  customZone: string;
  selectedIds: string[];
  onToggle: (id: string) => void;
  onOpenDetail: (id: string) => void;
}

const STATUS_TEXT: Record<LogRecord['status'], string> = {
  resolved: '已归一',
  ambiguous: 'DST 歧义',
  gap: 'DST 缺口',
  unresolved: '无法推断',
};

export function RecordTable({
  records,
  allRecordsCount,
  displayMode,
  customZone,
  selectedIds,
  onToggle,
  onOpenDetail,
}: Props) {
  const selectedSet = new Set(selectedIds);

  return (
    <section className="table-wrap">
      <table className="record-table">
        <thead>
          <tr>
            <th className="col-check">选择</th>
            <th>事件 ID</th>
            <th>设备 / 型号</th>
            <th>区域</th>
            <th>原始时间戳（原值保留）</th>
            <th>推断依据</th>
            <th>状态</th>
            <th>绝对时间（{displayMode === 'utc' ? 'UTC' : displayMode === 'custom' ? customZone : '源时区'}）</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => {
            return (
              <tr key={r.id} className={`row-${r.status}`}>
                <td className="col-check">
                  <input
                    type="checkbox"
                    checked={selectedSet.has(r.id)}
                    onChange={() => onToggle(r.id)}
                    aria-label={`选择 ${r.eventId}`}
                  />
                </td>
                <td>{r.eventId}</td>
                <td>
                  <div>{r.deviceId || '—'}</div>
                  <div className="cell-sub">{r.deviceProfile || '（无型号）'}</div>
                </td>
                <td>{r.region || '—'}</td>
                <td>
                  <code className="raw-time">{r.wallTimeRaw || '（缺失）'}</code>
                </td>
                <td className="cell-note">
                  <div>{r.inferenceNote || '—'}</div>
                  {r.inferredZone && <div className="cell-sub">{r.inferredZone}</div>}
                </td>
                <td>
                  <span className={`badge badge-${r.status}`}>
                    {STATUS_TEXT[r.status]}
                  </span>
                  {r.issue && <div className="cell-issue">{r.issue}</div>}
                </td>
                <td>
                  {r.absoluteMs !== null ? (
                    <>
                      <div>{formatRecordTime(r, displayMode, customZone)}</div>
                      <div className="cell-sub">
                        记录偏移 {formatOffset(r.offsetMinutes ?? 0)}
                      </div>
                    </>
                  ) : (
                    <span className="not-normalized">未改写（保留原值）</span>
                  )}
                </td>
                <td>
                  <button className="btn btn-small" onClick={() => onOpenDetail(r.id)}>
                    详情 / 修正
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {records.length === 0 && (
        <p className="empty-filter">当前筛选下没有记录（共 {allRecordsCount} 条）。</p>
      )}
    </section>
  );
}

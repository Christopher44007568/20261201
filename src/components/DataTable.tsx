import { ArrowUpRight, Clock3, Radio, ScanLine } from 'lucide-react';
import { splitTimestamp, valueDigits } from '../lib/format';
import type { ObservationRecord, RuleCode } from '../types';
import { RULE_META } from '../types';

interface DataTableProps {
  records: ObservationRecord[];
  selectedId: number | null;
  onSelect: (record: ObservationRecord) => void;
}

function FlagBadge({ code }: { code: RuleCode }) {
  const meta = RULE_META[code];
  return (
    <span
      className={`flag-badge flag-${code}`}
      title={meta.description}
      style={{ '--flag-color': meta.color } as React.CSSProperties}
    >
      <i />
      {meta.short}
    </span>
  );
}

function ReadingsCell({ record }: { record: ObservationRecord }) {
  const grouped = new Map<string, typeof record.readings>();
  for (const reading of record.readings) {
    const key = reading.parameter.trim().toLowerCase();
    grouped.set(key, [...(grouped.get(key) ?? []), reading]);
  }
  const groups = [...grouped.entries()];
  const visible = groups.slice(0, 3);
  return (
    <div className="reading-chips">
      {visible.map(([key, readings]) => {
        const units = new Set(readings.map((reading) => reading.unit.trim().toLowerCase()));
        return (
          <span className={`reading-chip ${units.size > 1 ? 'conflict' : ''}`} key={key}>
            <b>{readings[0].parameter}</b>
            {readings.map((reading, index) => (
              <span key={reading.id}>
                {index > 0 && <em>/</em>}
                {valueDigits(reading.value)}
                <small>{reading.unit}</small>
              </span>
            ))}
          </span>
        );
      })}
      {groups.length > visible.length && (
        <span className="reading-more">+{groups.length - visible.length}</span>
      )}
    </div>
  );
}

export function DataTable({ records, selectedId, onSelect }: DataTableProps) {
  if (records.length === 0) {
    return (
      <div className="table-empty">
        <span className="empty-radar">
          <ScanLine size={28} />
        </span>
        <strong>当前筛选没有匹配记录</strong>
        <p>尝试清除规则筛选或搜索关键词。</p>
      </div>
    );
  }
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th className="status-col">状态</th>
            <th className="source-col">站点 / 设备</th>
            <th className="time-col">观测时间</th>
            <th>参数读数</th>
            <th className="timezone-col">时区</th>
            <th className="action-col" aria-label="操作" />
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const time = splitTimestamp(record.timestamp);
            return (
              <tr
                key={record.id}
                className={selectedId === record.id ? 'selected' : ''}
                onClick={() => onSelect(record)}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onSelect(record);
                }}
              >
                <td className="status-col">
                  <div className="flag-stack">
                    {record.flags.length === 0 ? (
                      <span className="clean-badge">
                        <i /> 通过
                      </span>
                    ) : (
                      record.flags.map((flag) => <FlagBadge key={flag} code={flag} />)
                    )}
                  </div>
                </td>
                <td className="source-col">
                  <div className="source-cell">
                    <span className="station-mark">
                      <Radio size={12} />
                    </span>
                    <div>
                      <strong>{record.station}</strong>
                      <span>{record.device}</span>
                    </div>
                  </div>
                </td>
                <td className="time-col">
                  <div className="timestamp-cell">
                    <strong>{time.date}</strong>
                    <span>{time.time || record.timestamp}</span>
                  </div>
                </td>
                <td>
                  <ReadingsCell record={record} />
                </td>
                <td className="timezone-col">
                  <span
                    className={`timezone-pill ${
                      record.timezoneState !== 'explicit' ? 'uncertain' : ''
                    }`}
                    title={
                      record.timezoneState === 'explicit'
                        ? '时间带明确偏移或时区'
                        : record.timezoneState === 'inferred'
                          ? '从校准参数推断，尚未确认'
                          : '缺少时区信息'
                    }
                  >
                    {record.timezoneState === 'explicit' ? <Clock3 size={12} /> : <i />}
                    {record.timezone || '未知'}
                  </span>
                </td>
                <td className="action-col">
                  <button
                    className="row-inspect"
                    aria-label={`检查 ${record.station} ${record.device}`}
                  >
                    检查
                    <ArrowUpRight size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

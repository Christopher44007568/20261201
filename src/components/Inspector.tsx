import { useEffect, useState } from 'react';
import { Clock3, Fingerprint, Save, Trash2, X } from 'lucide-react';
import type {
  ObservationRecord,
  RecordUpdate,
  RuleCode,
} from '../types';
import { RULE_META } from '../types';

interface InspectorProps {
  record: ObservationRecord;
  busy: boolean;
  onClose: () => void;
  onSave: (update: RecordUpdate) => void;
}

export function Inspector({ record, busy, onClose, onSave }: InspectorProps) {
  const [station, setStation] = useState(record.station);
  const [device, setDevice] = useState(record.device);
  const [timestamp, setTimestamp] = useState(record.timestamp);
  const [timezone, setTimezone] = useState(record.timezone);
  const [timezoneConfirmed, setTimezoneConfirmed] = useState(
    record.timezoneState === 'explicit',
  );
  const [readings, setReadings] = useState(() =>
    record.readings.map((reading) => ({
      id: reading.id,
      parameter: reading.parameter,
      value: reading.value === null ? '' : String(reading.value),
      unit: reading.unit,
      rawValue: reading.rawValue,
      sourceRow: reading.sourceRow,
      remove: false,
    })),
  );

  useEffect(() => {
    setStation(record.station);
    setDevice(record.device);
    setTimestamp(record.timestamp);
    setTimezone(record.timezone);
    setTimezoneConfirmed(record.timezoneState === 'explicit');
    setReadings(
      record.readings.map((reading) => ({
        id: reading.id,
        parameter: reading.parameter,
        value: reading.value === null ? '' : String(reading.value),
        unit: reading.unit,
        rawValue: reading.rawValue,
        sourceRow: reading.sourceRow,
        remove: false,
      })),
    );
  }, [record]);

  const updateReading = (
    id: number,
    patch: Partial<(typeof readings)[number]>,
  ) => {
    setReadings((current) =>
      current.map((reading) => (reading.id === id ? { ...reading, ...patch } : reading)),
    );
  };

  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside
        className="inspector-drawer"
        onMouseDown={(event) => event.stopPropagation()}
        aria-label="记录检查器"
      >
        <header className="drawer-header">
          <div>
            <span className="eyebrow">ROW INSPECTOR</span>
            <h2>修复记录 #{record.id}</h2>
            <p>源数据自第 {record.sourceStartRow} 行起</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="关闭检查器">
            <X size={20} />
          </button>
        </header>

        <div className="inspector-body">
          <section className={`issue-banner ${record.flags.length ? 'has-issues' : ''}`}>
            <div className="issue-banner-title">
              <Fingerprint size={17} />
              {record.flags.length
                ? `命中 ${record.flags.length} 类校验规则`
                : '此记录已通过全部校验'}
            </div>
            <div className="issue-list">
              {record.flags.map((flag: RuleCode) => (
                <span key={flag} style={{ '--flag-color': RULE_META[flag].color } as React.CSSProperties}>
                  {RULE_META[flag].label}
                </span>
              ))}
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span>归并键</span>
              <small>修改站点、设备或时间后会重新归并</small>
            </div>
            <div className="field-grid">
              <label>
                <span>站点</span>
                <input value={station} onChange={(event) => setStation(event.target.value)} />
              </label>
              <label>
                <span>设备</span>
                <input value={device} onChange={(event) => setDevice(event.target.value)} />
              </label>
            </div>
            <label>
              <span>观测时间</span>
              <input
                value={timestamp}
                onChange={(event) => setTimestamp(event.target.value)}
                spellCheck={false}
              />
            </label>
            <label>
              <span>
                时区 <Clock3 size={12} />
              </span>
              <input
                value={timezone}
                placeholder="Asia/Shanghai 或 +08:00"
                onChange={(event) => {
                  setTimezone(event.target.value);
                  setTimezoneConfirmed(!!event.target.value);
                }}
              />
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={timezoneConfirmed}
                onChange={(event) => setTimezoneConfirmed(event.target.checked)}
              />
              <span>我已核对此时区，可解除“时区不明”</span>
            </label>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span>参数读数</span>
              <small>{readings.filter((reading) => !reading.remove).length} 条</small>
            </div>
            <div className="reading-editor-list">
              {readings.map((reading) => (
                <div className={`reading-editor ${reading.remove ? 'is-removed' : ''}`} key={reading.id}>
                  <div className="reading-editor-head">
                    <label>
                      <span>参数</span>
                      <input
                        value={reading.parameter}
                        onChange={(event) =>
                          updateReading(reading.id, { parameter: event.target.value })
                        }
                      />
                    </label>
                    <button
                      className={`remove-reading ${reading.remove ? 'active' : ''}`}
                      onClick={() => updateReading(reading.id, { remove: !reading.remove })}
                      title={reading.remove ? '恢复此读数' : '事务提交时移除此读数'}
                    >
                      <Trash2 size={14} />
                      {reading.remove ? '恢复' : '移除'}
                    </button>
                  </div>
                  <div className="reading-editor-values">
                    <label>
                      <span>值</span>
                      <input
                        value={reading.value}
                        onChange={(event) => updateReading(reading.id, { value: event.target.value })}
                      />
                    </label>
                    <label>
                      <span>单位</span>
                      <input
                        value={reading.unit}
                        onChange={(event) => updateReading(reading.id, { unit: event.target.value })}
                      />
                    </label>
                  </div>
                  <div className="reading-source">
                    CSV 行 {reading.sourceRow} · 原始值 {reading.rawValue || '空'}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <footer className="drawer-footer">
          <p>保存将创建一个事务；撤销会精确恢复字段值与规则命中数。</p>
          <div className="modal-actions">
            <button className="button ghost" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button
              className="button primary"
              disabled={busy}
              onClick={() =>
                onSave({
                  id: record.id,
                  station,
                  device,
                  timestamp,
                  timezone,
                  timezoneConfirmed,
                  readings: readings.map((reading) => ({
                    id: reading.id,
                    parameter: reading.parameter,
                    value: reading.value,
                    unit: reading.unit,
                    delete: reading.remove,
                  })),
                })
              }
            >
              <Save size={15} />
              保存为事务
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}

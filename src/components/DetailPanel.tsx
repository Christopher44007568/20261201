import { useState } from 'react';
import type { LogRecord } from '../types';
import type { DisplayZoneMode } from '../state/store';
import { displayZoneFor, formatRecordTime, COMMON_ZONES } from '../lib/display';
import { formatInstant } from '../lib/timeEngine';

interface Props {
  record: LogRecord;
  displayMode: DisplayZoneMode;
  customZone: string;
  onClose: () => void;
  onPickCandidate: (recordId: string, candidateIndex: number) => void;
  onManualZone: (recordId: string, zone: string) => void;
}

export function DetailPanel({
  record,
  displayMode,
  customZone,
  onClose,
  onPickCandidate,
  onManualZone,
}: Props) {
  const [zone, setZone] = useState<string>(COMMON_ZONES[1] ?? 'Asia/Shanghai');
  const displayZone = displayZoneFor(record, displayMode, customZone);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <aside className="detail-panel" onClick={(e) => e.stopPropagation()}>
        <header className="detail-header">
          <h2>记录详情 · {record.eventId}</h2>
          <button className="btn btn-small" onClick={onClose}>
            关闭
          </button>
        </header>

        <div className="detail-body">
          <section>
            <h3>来源追溯</h3>
            <dl className="kv">
              <dt>源文件</dt>
              <dd>{record.sourceName}</dd>
              <dt>行号</dt>
              <dd>第 {record.rowIndex + 1} 条数据行</dd>
              <dt>记录 ID</dt>
              <dd>{record.id}</dd>
            </dl>
          </section>

          <section>
            <h3>原始字段（逐字保留，永不改写）</h3>
            <pre className="raw-json">{JSON.stringify(record.raw, null, 2)}</pre>
          </section>

          <section>
            <h3>推断与归一</h3>
            <dl className="kv">
              <dt>原始时间戳</dt>
              <dd>
                <code>{record.wallTimeRaw || '（缺失）'}</code>
              </dd>
              <dt>推断结论</dt>
              <dd>{record.inferenceNote || '—'}</dd>
              <dt>当前状态</dt>
              <dd className={`text-${record.status}`}>{record.status}</dd>
              {record.issue && (
                <>
                  <dt>问题说明</dt>
                  <dd className="text-warning">{record.issue}</dd>
                </>
              )}
              {record.absoluteMs !== null && (
                <>
                  <dt>绝对时刻（UTC epoch ms）</dt>
                  <dd>{record.absoluteMs}</dd>
                  <dt>当前展示时区</dt>
                  <dd>{displayZone}</dd>
                  <dt>展示时间</dt>
                  <dd>{formatRecordTime(record, displayMode, customZone)}</dd>
                  <dt>UTC 绝对时间</dt>
                  <dd>{formatInstant(record.absoluteMs, 'UTC')}</dd>
                </>
              )}
            </dl>
          </section>

          {record.candidates.length > 0 && (
            <section>
              <h3>候选绝对时刻</h3>
              <ul className="candidate-list">
                {record.candidates.map((c, idx) => (
                  <li
                    key={idx}
                    className={
                      record.absoluteMs === c.absoluteMs ? 'candidate-picked' : ''
                    }
                  >
                    <div>
                      <strong>候选 {idx + 1}</strong>：{c.label}
                    </div>
                    <div className="cell-sub">
                      UTC {formatInstant(c.absoluteMs, 'UTC')}
                    </div>
                  </li>
                ))}
              </ul>
              {record.status !== 'resolved' && (
                <>
                  <p className="hint">
                    存在多个候选或墙钟不存在，系统未自动改写。可在此单条选择，或在主界面批量处理；
                    所有修正均可整体撤销。
                  </p>
                  <div className="detail-actions">
                    {record.candidates.map((c, idx) => (
                      <button
                        key={idx}
                        className="btn btn-small"
                        onClick={() => onPickCandidate(record.id, idx)}
                      >
                        采用候选 {idx + 1}（{c.label}）
                      </button>
                    ))}
                  </div>
                </>
              )}
              {record.status === 'resolved' && (
                <p className="cell-sub">该记录已唯一确定，无需人工选择。</p>
              )}
            </section>
          )}

          <section>
            <h3>修正痕迹</h3>
            {record.corrections.length === 0 ? (
              <p className="cell-sub">尚无人工修正。</p>
            ) : (
              <ol className="correction-list">
                {record.corrections.map((c, idx) => (
                  <li key={idx}>
                    {new Date(c.at).toLocaleString()} · {c.action} · {c.detail}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {record.status === 'unresolved' && record.wall && (
            <section>
              <h3>人工指定时区</h3>
              <div className="detail-actions">
                <select
                  className="zone-select"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                >
                  {COMMON_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn-small"
                  onClick={() => onManualZone(record.id, zone)}
                >
                  按此时区重新解析
                </button>
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { ArrowRight, Layers3, LoaderCircle, WandSparkles, X } from 'lucide-react';
import { formatNumber } from '../lib/format';
import type { BulkRequest, RuleCode } from '../types';
import { RULE_META } from '../types';

interface BulkDialogProps {
  rule: RuleCode | null;
  ruleCount: number;
  filteredCount: number;
  busy: boolean;
  onClose: () => void;
  onApply: (request: BulkRequest) => void;
}

const TIMEZONES = [
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

export function BulkDialog({
  rule,
  ruleCount,
  filteredCount,
  busy,
  onClose,
  onApply,
}: BulkDialogProps) {
  const [scope, setScope] = useState<'filtered' | 'all'>('filtered');
  const [timezone, setTimezone] = useState('Asia/Shanghai');
  const [targetUnit, setTargetUnit] = useState('');
  const [duplicateStrategy, setDuplicateStrategy] = useState<'keep-first' | 'keep-last'>(
    'keep-first',
  );

  useEffect(() => {
    if (!rule) return;
    setScope('filtered');
    setTimezone('Asia/Shanghai');
    setTargetUnit('');
    setDuplicateStrategy('keep-first');
  }, [rule]);

  if (!rule) return null;
  const meta = RULE_META[rule];
  const scopedCount = scope === 'filtered' ? filteredCount : ruleCount;

  const apply = () => {
    let operation: BulkRequest['operation'];
    if (rule === 'timezone') operation = { rule, timezone };
    else if (rule === 'unit') operation = { rule, targetUnit: targetUnit || undefined };
    else if (rule === 'range') operation = { rule, strategy: 'clamp' };
    else operation = { rule, strategy: duplicateStrategy };
    onApply({ rule, scope, operation });
  };

  return (
    <div className="modal-backdrop" onMouseDown={busy ? undefined : onClose}>
      <section
        className="modal bulk-modal"
        style={{ '--rule-color': meta.color } as React.CSSProperties}
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-title"
      >
        <header className="modal-header">
          <div>
            <span className="eyebrow">BATCH TRANSACTION</span>
            <h2 id="bulk-title">批量转换 · {meta.label}</h2>
            <p>{meta.description}。同一次提交可整体撤销。</p>
          </div>
          <button className="icon-button" onClick={onClose} disabled={busy} aria-label="关闭">
            <X size={20} />
          </button>
        </header>

        <div className="bulk-count">
          <div className="bulk-count-icon">
            <Layers3 size={20} />
          </div>
          <div>
            <strong>{formatNumber(ruleCount)}</strong>
            <span>条记录命中此规则</span>
          </div>
          <div className="bulk-count-divider" />
          <div>
            <strong>{formatNumber(filteredCount)}</strong>
            <span>条处于当前筛选</span>
          </div>
        </div>

        <section className="form-section">
          <div className="form-section-title">
            <span>作用范围</span>
            <small>只会转换命中当前规则的记录</small>
          </div>
          <div className="scope-options">
            <button
              className={scope === 'filtered' ? 'active' : ''}
              onClick={() => setScope('filtered')}
            >
              <span>当前筛选内</span>
              <small>{formatNumber(filteredCount)} 条记录</small>
            </button>
            <button className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>
              <span>全部数据集</span>
              <small>{formatNumber(ruleCount)} 条命中记录</small>
            </button>
          </div>
        </section>

        <section className="form-section">
          <div className="form-section-title">
            <span>转换策略</span>
            <WandSparkles size={14} />
          </div>
          {rule === 'timezone' && (
            <div className="operation-stack">
              <label>
                <span>指定可信时区</span>
                <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                  {TIMEZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
              </label>
              <p className="operation-note">
                记录将标记为“时区已确认”，批量提交后该规则命中数会相应下降。
              </p>
            </div>
          )}
          {rule === 'unit' && (
            <div className="operation-stack">
              <label>
                <span>目标单位</span>
                <input
                  value={targetUnit}
                  onChange={(event) => setTargetUnit(event.target.value)}
                  placeholder="留空则使用校准标准单位"
                />
              </label>
              <div className="unit-presets">
                {['°C', '°F', '%', 'hPa', 'Pa', 'µg/m³'].map((unit) => (
                  <button key={unit} onClick={() => setTargetUnit(unit)}>
                    {unit}
                  </button>
                ))}
              </div>
              <p className="operation-note">
                温度和压力等单位使用可逆换算；不可换算的单位保持原值并继续命中规则。
              </p>
            </div>
          )}
          {rule === 'range' && (
            <div className="operation-summary">
              <ArrowRight size={16} />
              <div>
                <strong>按校准上下限截断</strong>
                <span>保留采样点，将越界值收敛至最近的安全边界。</span>
              </div>
            </div>
          )}
          {rule === 'duplicate' && (
            <div className="scope-options duplicate-options">
              <button
                className={duplicateStrategy === 'keep-first' ? 'active' : ''}
                onClick={() => setDuplicateStrategy('keep-first')}
              >
                <span>保留最早采样</span>
                <small>按 CSV 行号</small>
              </button>
              <button
                className={duplicateStrategy === 'keep-last' ? 'active' : ''}
                onClick={() => setDuplicateStrategy('keep-last')}
              >
                <span>保留最新采样</span>
                <small>按 CSV 行号</small>
              </button>
            </div>
          )}
        </section>

        <footer className="modal-footer">
          <span className="privacy-note">预计处理 {formatNumber(scopedCount)} 条筛选记录</span>
          <div className="modal-actions">
            <button className="button ghost" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button className="button primary" onClick={apply} disabled={busy}>
              {busy ? <LoaderCircle size={16} className="spin" /> : <WandSparkles size={16} />}
              {busy ? '正在提交事务' : '套用并创建事务'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

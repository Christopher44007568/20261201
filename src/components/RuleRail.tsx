import {
  AlertTriangle,
  Braces,
  CheckCircle2,
  Clock3,
  Copy,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import { formatNumber, formatBytes } from '../lib/format';
import type { DatasetSummary, FilterState, RuleCode } from '../types';
import { RULE_META } from '../types';

const RULE_ICONS: Record<RuleCode, React.ReactNode> = {
  duplicate: <Copy size={17} />,
  timezone: <Clock3 size={17} />,
  unit: <Ruler size={17} />,
  range: <AlertTriangle size={17} />,
};

interface RuleRailProps {
  summary: DatasetSummary;
  filter: FilterState;
  onToggleRule: (rule: RuleCode) => void;
  onBulk: (rule: RuleCode) => void;
  onOnlyFlagged: (value: boolean) => void;
  onUnit: (unit: string) => void;
  onClearRules: () => void;
}

export function RuleRail({
  summary,
  filter,
  onToggleRule,
  onBulk,
  onOnlyFlagged,
  onUnit,
  onClearRules,
}: RuleRailProps) {
  const total = summary.recordCount;
  return (
    <aside className="rule-rail">
      <section className="rail-section dataset-card">
        <div className="section-label">当前数据集</div>
        <div className="dataset-file">
          <span className="dataset-icon">
            <CheckCircle2 size={18} />
          </span>
          <div>
            <strong title={summary.csvName}>{summary.csvName || '尚未导入'}</strong>
            <span>
              {formatBytes(summary.sourceBytes)} · {formatNumber(summary.recordCount)} 归并记录
            </span>
          </div>
        </div>
        <div className="dataset-grid">
          <div>
            <span>采样读数</span>
            <strong>{formatNumber(summary.readingCount)}</strong>
          </div>
          <div>
            <span>命中记录</span>
            <strong className={summary.flaggedCount ? 'warn-text' : ''}>
              {formatNumber(summary.flaggedCount)}
            </strong>
          </div>
        </div>
      </section>

      <section className="rail-section">
        <div className="section-heading">
          <span className="section-label">校验规则</span>
          <SlidersHorizontal size={14} />
        </div>
        <div className="filter-switch" role="group" aria-label="数据范围">
          <button
            className={!filter.onlyFlagged && filter.rules.length === 0 ? 'active' : ''}
            onClick={onClearRules}
          >
            全部记录
          </button>
          <button
            className={filter.onlyFlagged ? 'active' : ''}
            onClick={() => onOnlyFlagged(!filter.onlyFlagged)}
          >
            仅异常
          </button>
        </div>

        <div className="rule-list">
          {(Object.keys(RULE_META) as RuleCode[]).map((rule) => {
            const count = summary.ruleCounts[rule];
            const selected = filter.rules.includes(rule);
            const meta = RULE_META[rule];
            return (
              <div
                className={`rule-card ${selected ? 'selected' : ''}`}
                key={rule}
                style={{ '--rule-color': meta.color } as React.CSSProperties}
              >
                <button
                  className="rule-main"
                  onClick={() => onToggleRule(rule)}
                  title={meta.description}
                >
                  <span className="rule-icon">{RULE_ICONS[rule]}</span>
                  <span className="rule-copy">
                    <span>{meta.label}</span>
                    <small>{meta.description}</small>
                  </span>
                  <strong className="rule-count">{formatNumber(count)}</strong>
                </button>
                <div className="rule-meter">
                  <span style={{ width: `${total ? Math.max(2, (count / total) * 100) : 0}%` }} />
                </div>
                <button
                  className="rule-batch"
                  onClick={() => onBulk(rule)}
                  disabled={count === 0}
                >
                  批量转换 <span>→</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rail-section compact-section">
        <div className="section-heading">
          <span className="section-label">单位筛选</span>
          <Ruler size={14} />
        </div>
        <select value={filter.unit} onChange={(event) => onUnit(event.target.value)}>
          <option value="">全部单位</option>
          <option value="°C">°C</option>
          <option value="°F">°F</option>
          <option value="%">%</option>
          <option value="hPa">hPa</option>
          <option value="µg/m³">µg/m³</option>
          <option value="Pa">Pa</option>
          <option value="m/s">m/s</option>
        </select>
      </section>

      <section className="rail-section calibration-card">
        <div className="section-heading">
          <span className="section-label">校准参数</span>
          <Braces size={14} />
        </div>
        {summary.calibration ? (
          <>
            <div className="calibration-numbers">
              <div>
                <strong>{summary.calibration.ruleCount}</strong>
                <span>规则</span>
              </div>
              <div>
                <strong>{summary.calibration.parameterCount}</strong>
                <span>参数</span>
              </div>
              <div>
                <strong>{summary.calibration.stationCount || '—'}</strong>
                <span>站点</span>
              </div>
            </div>
            <div className="timezone-line">
              <Clock3 size={13} />
              默认时区 {summary.calibration.defaultTimezone || '未声明'}
            </div>
            {summary.calibration.warnings.length > 0 && (
              <div className="calibration-warning">
                {summary.calibration.warnings[0]}
              </div>
            )}
          </>
        ) : (
          <p className="muted-copy">未载入校准 JSON，仅执行结构性校验。</p>
        )}
      </section>
    </aside>
  );
}

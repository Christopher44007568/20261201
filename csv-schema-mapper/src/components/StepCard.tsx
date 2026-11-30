import type { Step, StepResult } from '../engine/types';
import { STEP_TYPE_LABELS } from '../engine/types';
import { ExampleDiff } from './ExampleDiff';

interface Props {
  step: Step;
  index: number;
  total: number;
  availableColumns: string[];
  result?: StepResult;
  onChange: (patch: Partial<Step>) => void;
  onToggle: () => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}

const STATUS_BADGE: Record<StepResult['status'], { label: string; className: string }> = {
  success: { label: '成功', className: 'ok' },
  error: { label: '错误', className: 'error' },
  disabled: { label: '已禁用', className: 'disabled' },
};

export function StepCard({
  step,
  index,
  total,
  availableColumns,
  result,
  onChange,
  onToggle,
  onRemove,
  onMove,
}: Props) {
  const statusClass = result ? `status-${result.status}` : '';
  const badge = result ? STATUS_BADGE[result.status] : null;

  return (
    <div className={`step-card ${statusClass} ${step.enabled ? '' : 'disabled'}`}>
      <div className="step-head">
        <span className="badge type">{STEP_TYPE_LABELS[step.type]}</span>
        <div className="step-title">
          <input
            className="name-input"
            value={step.name}
            onChange={(event) => onChange({ name: event.target.value } as Partial<Step>)}
            aria-label="步骤名称"
          />
        </div>
        {badge && <span className={`badge ${badge.className}`}>{badge.label}</span>}
        <label className="checkbox-row" style={{ margin: 0 }}>
          <input type="checkbox" checked={step.enabled} onChange={onToggle} />
          启用
        </label>
        <button className="icon-btn" disabled={index === 0} onClick={() => onMove(-1)} title="上移">
          ↑
        </button>
        <button className="icon-btn" disabled={index === total - 1} onClick={() => onMove(1)} title="下移">
          ↓
        </button>
        <button className="icon-btn danger" onClick={onRemove} title="删除">
          ✕
        </button>
      </div>

      <div className="step-body">
        <StepForm step={step} columns={availableColumns} onChange={onChange} />
      </div>

      <div className="step-footer">
        {result?.status === 'error' && <div className="error-box">错误：{result.error}</div>}
        {result && result.status !== 'disabled' && (
          <>
            <div className="metric-line">
              <span className="metric warn">受影响行数：{result.affectedRows}</span>
              <span className="small">
                输入 {result.input.rows.length} 行 → 输出 {result.output.rows.length} 行，
                {result.output.columns.length} 列
              </span>
            </div>
            <ExampleDiff
              examples={result.examples}
              dropped={step.type === 'dropEmpty' && result.status === 'success'}
            />
          </>
        )}
        {result?.status === 'disabled' && <div className="small">该步骤已禁用，数据原样传递。</div>}
      </div>
    </div>
  );
}

function ColumnSelect({
  value,
  columns,
  placeholder,
  onSelect,
}: {
  value: string;
  columns: string[];
  placeholder: string;
  onSelect: (value: string) => void;
}) {
  return (
    <select value={value} onChange={(event) => onSelect(event.target.value)}>
      <option value="">{placeholder}</option>
      {columns.map((column) => (
        <option key={column} value={column}>
          {column}
        </option>
      ))}
    </select>
  );
}

function StepForm({
  step,
  columns,
  onChange,
}: {
  step: Step;
  columns: string[];
  onChange: (patch: Partial<Step>) => void;
}) {
  switch (step.type) {
    case 'rename':
      return (
        <>
          <div className="field-row">
            <label>源列</label>
            <ColumnSelect
              value={step.sourceColumn}
              columns={columns}
              placeholder="选择要重命名的列"
              onSelect={(value) => onChange({ sourceColumn: value } as Partial<Step>)}
            />
          </div>
          <div className="field-row">
            <label>新列名</label>
            <input
              value={step.targetColumn}
              placeholder="目标 Schema 列名"
              onChange={(event) => onChange({ targetColumn: event.target.value } as Partial<Step>)}
            />
          </div>
        </>
      );

    case 'split':
      return (
        <>
          <div className="field-row">
            <label>源列</label>
            <ColumnSelect
              value={step.sourceColumn}
              columns={columns}
              placeholder="选择要拆分的列"
              onSelect={(value) => onChange({ sourceColumn: value } as Partial<Step>)}
            />
          </div>
          <div className="field-row">
            <label>分隔符</label>
            <input
              value={step.delimiter}
              onChange={(event) => onChange({ delimiter: event.target.value } as Partial<Step>)}
            />
          </div>
          {step.targetColumns.map((target, targetIndex) => (
            <div className="field-row" key={targetIndex}>
              <label>目标列 {targetIndex + 1}</label>
              <input
                value={target}
                placeholder={`输出列 ${targetIndex + 1}`}
                onChange={(event) => {
                  const next = [...step.targetColumns];
                  next[targetIndex] = event.target.value;
                  onChange({ targetColumns: next } as Partial<Step>);
                }}
              />
            </div>
          ))}
          <div className="field-row">
            <button
              onClick={() =>
                onChange({ targetColumns: [...step.targetColumns, ''] } as Partial<Step>)
              }
            >
              + 增加目标列
            </button>
            <button
              disabled={step.targetColumns.length <= 2}
              onClick={() =>
                onChange({ targetColumns: step.targetColumns.slice(0, -1) } as Partial<Step>)
              }
            >
              − 移除末列
            </button>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.restIntoLast}
              onChange={(event) => onChange({ restIntoLast: event.target.checked } as Partial<Step>)}
            />
            超出部分保留在最后一列
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.removeSource}
              onChange={(event) => onChange({ removeSource: event.target.checked } as Partial<Step>)}
            />
            拆分后删除源列
          </label>
        </>
      );

    case 'concat':
      return (
        <>
          {step.sourceColumns.map((source, sourceIndex) => (
            <div className="field-row" key={sourceIndex}>
              <label>源列 {sourceIndex + 1}</label>
              <ColumnSelect
                value={source}
                columns={columns}
                placeholder="选择参与拼接的列"
                onSelect={(value) => {
                  const next = [...step.sourceColumns];
                  next[sourceIndex] = value;
                  onChange({ sourceColumns: next } as Partial<Step>);
                }}
              />
            </div>
          ))}
          <div className="field-row">
            <button
              onClick={() => onChange({ sourceColumns: [...step.sourceColumns, ''] } as Partial<Step>)}
            >
              + 增加源列
            </button>
            <button
              disabled={step.sourceColumns.length <= 2}
              onClick={() =>
                onChange({ sourceColumns: step.sourceColumns.slice(0, -1) } as Partial<Step>)}
            >
              − 移除末列
            </button>
          </div>
          <div className="field-row">
            <label>连接符</label>
            <input
              value={step.separator}
              onChange={(event) => onChange({ separator: event.target.value } as Partial<Step>)}
            />
          </div>
          <div className="field-row">
            <label>目标列</label>
            <input
              value={step.targetColumn}
              placeholder="拼接结果列名"
              onChange={(event) => onChange({ targetColumn: event.target.value } as Partial<Step>)}
            />
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.skipEmpty}
              onChange={(event) => onChange({ skipEmpty: event.target.checked } as Partial<Step>)}
            />
            跳过空值片段
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.removeSources}
              onChange={(event) => onChange({ removeSources: event.target.checked } as Partial<Step>)}
            />
            拼接后删除源列
          </label>
        </>
      );

    case 'enum':
      return (
        <>
          <div className="field-row">
            <label>源列</label>
            <ColumnSelect
              value={step.sourceColumn}
              columns={columns}
              placeholder="选择要归一的列"
              onSelect={(value) => onChange({ sourceColumn: value } as Partial<Step>)}
            />
          </div>
          <div className="field-row">
            <label>目标列</label>
            <input
              value={step.targetColumn}
              placeholder="归一结果列名"
              onChange={(event) => onChange({ targetColumn: event.target.value } as Partial<Step>)}
            />
          </div>
          {step.mappings.map((mapping, mappingIndex) => (
            <div className="mapping-row" key={mappingIndex}>
              <input
                value={mapping.from}
                placeholder="原始值"
                onChange={(event) => {
                  const next = step.mappings.map((item, index) =>
                    index === mappingIndex ? { ...item, from: event.target.value } : item,
                  );
                  onChange({ mappings: next } as Partial<Step>);
                }}
              />
              <span>→</span>
              <input
                value={mapping.to}
                placeholder="标准值"
                onChange={(event) => {
                  const next = step.mappings.map((item, index) =>
                    index === mappingIndex ? { ...item, to: event.target.value } : item,
                  );
                  onChange({ mappings: next } as Partial<Step>);
                }}
              />
              <button
                className="icon-btn danger"
                disabled={step.mappings.length <= 1}
                onClick={() =>
                  onChange({
                    mappings: step.mappings.filter((_, index) => index !== mappingIndex),
                  } as Partial<Step>)
                }
              >
                ✕
              </button>
            </div>
          ))}
          <button
            onClick={() => onChange({ mappings: [...step.mappings, { from: '', to: '' }] } as Partial<Step>)}
          >
            + 增加映射
          </button>
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>未匹配时</label>
            <input
              value={step.fallback}
              placeholder="留空 = 保留原值"
              onChange={(event) => onChange({ fallback: event.target.value } as Partial<Step>)}
            />
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.ignoreCase}
              onChange={(event) => onChange({ ignoreCase: event.target.checked } as Partial<Step>)}
            />
            忽略大小写匹配
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.removeSource}
              onChange={(event) => onChange({ removeSource: event.target.checked } as Partial<Step>)}
            />
            归一后删除源列
          </label>
        </>
      );

    case 'dropEmpty':
      return (
        <>
          <div className="field-row">
            <label>判空列</label>
            <div className="col-chips">
              {columns.map((column) => {
                const selected = step.columns.includes(column);
                return (
                  <button
                    key={column}
                    type="button"
                    className="chip"
                    style={selected ? { background: 'var(--primary-soft)', color: 'var(--primary)' } : undefined}
                    onClick={() => {
                      const next = selected
                        ? step.columns.filter((item) => item !== column)
                        : [...step.columns, column];
                      onChange({ columns: next } as Partial<Step>);
                    }}
                  >
                    {column}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.trimWhitespace}
              onChange={(event) => onChange({ trimWhitespace: event.target.checked } as Partial<Step>)}
            />
            将纯空白单元格视为空
          </label>
        </>
      );
  }
}

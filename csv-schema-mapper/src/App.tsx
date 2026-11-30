import { useEffect, useMemo, useRef, useState } from 'react';
import { DataTable } from './components/DataTable';
import { FileUpload } from './components/FileUpload';
import { StepCard } from './components/StepCard';
import { parseConfig, serializeConfig } from './engine/config';
import { createStep } from './engine/factory';
import { parseCsv, toCsv } from './engine/csv';
import { usePipeline } from './hooks/usePipeline';
import { downloadText, loadConfigLocal, readFileText, saveConfigLocal } from './lib/storage';
import type { PipelineConfig, Step, StepType, Table } from './engine/types';
import { STEP_TYPE_LABELS } from './engine/types';

const SAMPLE_CSV = [
  'full_name,grade,city,email',
  'Alice Wang,A,Shanghai ,alice@example.com',
  'Bob Li,b,Beijing,bob@example.com',
  'Carol Zhang,a,Shanghai,',
  'Dan Wu,, ,dan@example.com',
].join('\r\n');

function initialConfig(): PipelineConfig {
  return {
    version: 1,
    steps: [
      {
        id: 'demo-split',
        type: 'split',
        name: '拆分姓名',
        enabled: true,
        sourceColumn: 'full_name',
        targetColumns: ['first_name', 'last_name'],
        delimiter: ' ',
        restIntoLast: true,
        removeSource: true,
      },
      {
        id: 'demo-enum',
        type: 'enum',
        name: '等级归一',
        enabled: true,
        sourceColumn: 'grade',
        targetColumn: 'grade_norm',
        mappings: [
          { from: 'A', to: '优' },
          { from: 'B', to: '良' },
        ],
        fallback: '未知',
        ignoreCase: true,
        removeSource: true,
      },
      {
        id: 'demo-drop',
        type: 'dropEmpty',
        name: '剔除等级空行',
        enabled: true,
        columns: ['grade_norm'],
        trimWhitespace: true,
      },
    ],
  };
}

interface Toast {
  text: string;
  kind: 'info' | 'error';
}

export default function App() {
  const [table, setTable] = useState<Table | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [config, setConfig] = useState<PipelineConfig>(() => {
    try {
      return loadConfigLocal() ?? initialConfig();
    } catch {
      return initialConfig();
    }
  });
  const [toast, setToast] = useState<Toast | null>(null);
  const configInputRef = useRef<HTMLInputElement>(null);

  const result = usePipeline(table, config);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist every edit to localStorage so reloading the page restores work.
  useEffect(() => {
    try {
      saveConfigLocal(config);
    } catch {
      // Storage may be unavailable (private mode); file export still works.
    }
  }, [config]);

  const resultByStep = useMemo(() => {
    const map = new Map<string, NonNullable<typeof result>['steps'][number]>();
    result?.steps.forEach((stepResult) => map.set(stepResult.stepId, stepResult));
    return map;
  }, [result]);

  function notify(text: string, kind: Toast['kind'] = 'info') {
    setToast({ text, kind });
  }

  function patchStep(stepId: string, patch: Partial<Step>) {
    setConfig((previous) => ({
      ...previous,
      steps: previous.steps.map((step) =>
        step.id === stepId ? ({ ...step, ...patch } as Step) : step,
      ),
    }));
  }

  function addStep(type: StepType) {
    setConfig((previous) => ({ ...previous, steps: [...previous.steps, createStep(type)] }));
  }

  function removeStep(stepId: string) {
    setConfig((previous) => ({
      ...previous,
      steps: previous.steps.filter((step) => step.id !== stepId),
    }));
  }

  function moveStep(stepId: string, direction: -1 | 1) {
    setConfig((previous) => {
      const steps = [...previous.steps];
      const index = steps.findIndex((step) => step.id === stepId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= steps.length) {
        return previous;
      }
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...previous, steps };
    });
  }

  function toggleStep(stepId: string) {
    setConfig((previous) => ({
      ...previous,
      steps: previous.steps.map((step) =>
        step.id === stepId ? ({ ...step, enabled: !step.enabled } as Step) : step,
      ),
    }));
  }

  function exportConfig() {
    downloadText('pipeline-config.json', serializeConfig(config), 'application/json');
    notify('配置已导出为 JSON 文件');
  }

  async function importConfig(file: File | undefined) {
    if (!file) {
      return;
    }
    try {
      const text = await readFileText(file);
      const restored = parseConfig(JSON.parse(text));
      setConfig(restored);
      notify(`已加载配置，共 ${restored.steps.length} 个步骤`);
    } catch (error) {
      notify(error instanceof Error ? error.message : '配置加载失败', 'error');
    }
  }

  function exportResult() {
    if (!result) {
      notify('请先载入 CSV 文件', 'error');
      return;
    }
    const base = fileName ? fileName.replace(/\.csv$/i, '') : 'result';
    downloadText(`${base}.mapped.csv`, toCsv(result.final), 'text/csv');
    notify('转换结果已导出');
  }

  function loadSample() {
    setTable(parseCsv(`${SAMPLE_CSV}\r\n`));
    setFileName('sample.csv');
    notify('已载入示例数据');
  }

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>公开数据 CSV 列映射编排器</h1>
          <div className="subtitle">
            纯浏览器本地运行 · 重命名 / 拆分 / 拼接 / 枚举归一 / 剔除空行
          </div>
        </div>
        <div className="toolbar">
          <button onClick={loadSample}>载入示例数据</button>
          <button onClick={exportConfig}>保存配置(JSON)</button>
          <button onClick={() => configInputRef.current?.click()}>加载配置</button>
          <button className="primary" onClick={exportResult} disabled={!table}>
            导出结果 CSV
          </button>
          <input
            ref={configInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => void importConfig(event.target.files?.[0])}
          />
        </div>
      </header>

      <div className="layout">
        <div>
          <FileUpload
            table={table}
            fileName={fileName}
            onLoaded={(name, parsed) => {
              setTable(parsed);
              setFileName(name);
              notify(`已载入 ${name}`);
            }}
            onError={(message) => notify(message, 'error')}
            onReset={() => {
              setTable(null);
              setFileName(null);
            }}
          />

          <div className="panel">
            <h2>2. 编排映射步骤</h2>
            <div className="add-bar">
              {(Object.keys(STEP_TYPE_LABELS) as StepType[]).map((type) => (
                <button key={type} onClick={() => addStep(type)}>
                  + {STEP_TYPE_LABELS[type]}
                </button>
              ))}
            </div>

            {config.steps.length === 0 && <div className="empty-hint">还没有步骤，从上方添加一个开始。</div>}

            {config.steps.map((step, index) => {
              const stepResult = resultByStep.get(step.id);
              const inputColumns = stepResult?.input.columns ?? table?.columns ?? [];
              return (
                <StepCard
                  key={step.id}
                  step={step}
                  index={index}
                  total={config.steps.length}
                  availableColumns={inputColumns}
                  result={stepResult}
                  onChange={(patch) => patchStep(step.id, patch)}
                  onToggle={() => toggleStep(step.id)}
                  onRemove={() => removeStep(step.id)}
                  onMove={(direction) => moveStep(step.id, direction)}
                />
              );
            })}
          </div>
        </div>

        <div>
          <div className="panel">
            <h2>实时执行概况</h2>
            {!result ? (
              <div className="empty-hint">载入 CSV 后，每一步的受影响行数与示例差异会实时显示。</div>
            ) : (
              <div className="metric-line">
                <span className={`metric ${result.hasErrors ? 'warn' : ''}`}>
                  {result.hasErrors ? '存在错误步骤' : '全部步骤通过'}
                </span>
                <span className="small">
                  最终 {result.final.columns.length} 列 · {result.final.rows.length} 行
                </span>
              </div>
            )}
          </div>
          {table && <DataTable title="原始数据" table={table} />}
          {result && <DataTable title="目标 Schema 结果" table={result.final} />}
        </div>
      </div>

      {toast && <div className={`toast ${toast.kind === 'error' ? 'error' : ''}`}>{toast.text}</div>}
    </div>
  );
}

import { useMemo, useState } from 'react';
import type { CandidateKey, CsvTable } from './lib/types';
import { evaluateKey } from './lib/keyStats';
import { buildEvaluationCsv } from './lib/exportEval';
import { sampleLeft, sampleRight } from './lib/sampleData';
import FileLoader from './components/FileLoader';
import KeyManager from './components/KeyManager';
import StatsPanel from './components/StatsPanel';

export default function App() {
  const [left, setLeft] = useState<CsvTable | null>(null);
  const [right, setRight] = useState<CsvTable | null>(null);
  const [keys, setKeys] = useState<CandidateKey[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedKey = keys.find((k) => k.id === selectedId) ?? null;

  const evaluation = useMemo(() => {
    if (!left || !right || !selectedKey) return null;
    return evaluateKey(left, right, selectedKey);
  }, [left, right, selectedKey]);

  const addKey = (key: CandidateKey) => {
    setKeys((prev) => [...prev, key]);
    setSelectedId(key.id);
  };

  const removeKey = (id: string) => {
    setKeys((prev) => prev.filter((k) => k.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const loadSamples = () => {
    const l = sampleLeft();
    const r = sampleRight();
    setLeft(l);
    setRight(r);
    const defaults: CandidateKey[] = [
      { id: 'sk1', name: '客户号', leftColumns: ['cust_id'], rightColumns: ['cust_id'] },
      { id: 'sk2', name: '客户号+区域', leftColumns: ['cust_id', 'region'], rightColumns: ['cust_id', 'region'] },
    ];
    setKeys(defaults);
    setSelectedId('sk1');
  };

  const exportCsv = () => {
    if (!left || !right || keys.length === 0) return;
    const evaluations = keys.map((k) => evaluateKey(left, right, k));
    const csv = buildEvaluationCsv(evaluations, left, right, new Date());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `join_key_evaluation_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ready = left !== null && right !== null;

  return (
    <div className="app">
      <header>
        <h1>跨表关联键验证台</h1>
        <p className="subtitle">
          纯浏览器本地计算 · 不上传数据 · 验证阶段不合并两份数据
        </p>
      </header>

      <section className="loaders">
        <FileLoader label="左表" table={left} onLoad={setLeft} />
        <FileLoader label="右表" table={right} onLoad={setRight} />
        <div className="file-loader">
          <div className="file-loader-head">
            <strong>快速体验</strong>
            <button onClick={loadSamples}>加载示例数据</button>
          </div>
          <div className="file-meta empty">内置订单 / 客户示例，含空值、重复与孤儿</div>
        </div>
      </section>

      {ready && (
        <>
          <KeyManager
            left={left}
            right={right}
            keys={keys}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onAdd={addKey}
            onRemove={removeKey}
          />
          {keys.length > 0 && (
            <div className="export-bar">
              <button className="export-btn" onClick={exportCsv}>
                导出全部候选键评估表（CSV）
              </button>
              <span className="hint">评估表保留原文件名与候选键来源列</span>
            </div>
          )}
          {evaluation && selectedKey ? (
            <StatsPanel evaluation={evaluation} left={left} right={right} />
          ) : (
            keys.length === 0 && <p className="hint">请添加至少一个候选键以查看统计。</p>
          )}
        </>
      )}
      {!ready && <p className="hint">请先加载左右两个 CSV 文件（或点击“加载示例数据”）。</p>}
    </div>
  );
}

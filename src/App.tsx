import { useEffect, useMemo, useState } from 'react';
import { buildThreeWay, type ThreeWayModel } from './lib/threeway';
import {
  buildMergedText,
  buildUnselectedList,
  initDecisions,
  isConflict,
  segmentChanged,
  unselectedToMarkdown,
  type DecisionMap,
} from './lib/merge';
import { SAMPLE_A, SAMPLE_B, SAMPLE_BASE } from './lib/sample';
import { downloadText } from './lib/download';
import { DocInput } from './components/InputPanel';
import { ClauseRowView } from './components/ClauseRowView';

const STORE_KEY = 'contract-merge-workbench-v1';

interface Persisted {
  base: string;
  a: string;
  b: string;
  decisions: DecisionMap;
}

function loadPersisted(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Persisted) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const persisted = useMemo(loadPersisted, []);
  const [base, setBase] = useState(persisted?.base ?? '');
  const [docA, setDocA] = useState(persisted?.a ?? '');
  const [docB, setDocB] = useState(persisted?.b ?? '');
  const [decisions, setDecisions] = useState<DecisionMap>(persisted?.decisions ?? {});
  const [showMerged, setShowMerged] = useState(false);

  const model: ThreeWayModel | null = useMemo(() => {
    if (!base.trim() || !docA.trim() || !docB.trim()) return null;
    return buildThreeWay(base, docA, docB);
  }, [base, docA, docB]);

  // 模型变化时，为新出现的差异段补默认决定，并清理失效段
  useEffect(() => {
    if (!model) return;
    setDecisions((prev) => {
      const next: DecisionMap = {};
      for (const seg of model.segments) {
        if (!segmentChanged(seg)) continue;
        next[seg.id] = prev[seg.id] ?? initDecisions(model)[seg.id];
      }
      return next;
    });
  }, [model]);

  useEffect(() => {
    localStorage.setItem(STORE_KEY, JSON.stringify({ base, a: docA, b: docB, decisions }));
  }, [base, docA, docB, decisions]);

  const stats = useMemo(() => {
    if (!model) return null;
    const changed = model.segments.filter(segmentChanged);
    const conflicts = changed.filter(isConflict);
    const unresolved = conflicts.filter((s) => (decisions[s.id]?.choice ?? 'base') === 'base');
    const missingRationale = changed.filter(
      (s) => decisions[s.id] && !decisions[s.id].rationale.trim(),
    );
    return { changed: changed.length, conflicts: conflicts.length, unresolved: unresolved.length, missingRationale: missingRationale.length };
  }, [model, decisions]);

  const mergedText = useMemo(
    () => (model ? buildMergedText(model, decisions) : ''),
    [model, decisions],
  );

  const exportMerged = () => downloadText('合并稿.txt', mergedText);
  const exportUnselected = () => {
    if (!model) return;
    downloadText('未选修改清单.md', unselectedToMarkdown(buildUnselectedList(model, decisions)));
  };
  const exportLog = () => {
    if (!model) return;
    const log = model.segments
      .filter(segmentChanged)
      .map((s) => ({ segmentId: s.id, ...decisions[s.id] }));
    downloadText('决定日志.json', JSON.stringify(log, null, 2));
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>合同修改案差异合并台</h1>
        <p>本地三方比对：基线合同 × 修改稿A × 修改稿B（数据仅保存在浏览器本地）</p>
      </header>

      <div className="toolbar">
        <button onClick={() => { setBase(SAMPLE_BASE); setDocA(SAMPLE_A); setDocB(SAMPLE_B); }}>
          载入示例合同
        </button>
        <button onClick={() => { setBase(''); setDocA(''); setDocB(''); setDecisions({}); }}>
          清空
        </button>
        {model && (
          <>
            <button onClick={exportMerged}>导出合并稿</button>
            <button onClick={exportUnselected}>导出未选修改清单</button>
            <button onClick={exportLog}>导出决定日志</button>
            <button onClick={() => setShowMerged((v) => !v)}>
              {showMerged ? '隐藏合并预览' : '预览合并稿'}
            </button>
          </>
        )}
      </div>

      <div className="inputs">
        <DocInput label="基线合同" value={base} onChange={setBase} />
        <DocInput label="修改稿A" value={docA} onChange={setDocA} />
        <DocInput label="修改稿B" value={docB} onChange={setDocB} />
      </div>

      {model && stats && (
        <>
          <div className="stats">
            <span>差异段 {stats.changed}</span>
            <span className={stats.conflicts ? 'warn' : ''}>冲突 {stats.conflicts}</span>
            <span className={stats.unresolved ? 'warn' : 'ok'}>
              未决冲突 {stats.unresolved}
            </span>
            <span className={stats.missingRationale ? 'warn' : 'ok'}>
              缺少依据 {stats.missingRationale}
            </span>
          </div>

          {showMerged && (
            <pre className="merged-preview">{mergedText}</pre>
          )}

          <main>
            {model.rows.map((row) => (
              <ClauseRowView
                key={row.key}
                row={row}
                decisions={decisions}
                onDecision={(id, next) => setDecisions((prev) => ({ ...prev, [id]: next }))}
              />
            ))}
          </main>
        </>
      )}
    </div>
  );
}

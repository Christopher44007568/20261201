import { useEffect, useMemo, useState } from 'react';
import FormatPanel from './components/FormatPanel';
import IssueList from './components/IssueList';
import ChangePreview from './components/ChangePreview';
import { analyze } from './lib/renumber';
import { DEFAULT_FORMATS, type LevelFormatConfig } from './lib/types';
import { SAMPLE_DOC } from './lib/sample';

const LS_TEXT = 'clause-renumber:text';
const LS_UNDO = 'clause-renumber:undo';
const LS_FORMATS = 'clause-renumber:formats';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [text, setText] = useState<string>(() => load(LS_TEXT, SAMPLE_DOC));
  const [formats, setFormats] = useState<LevelFormatConfig>(() =>
    load(LS_FORMATS, DEFAULT_FORMATS),
  );
  const [undoStack, setUndoStack] = useState<string[]>(() => load(LS_UNDO, []));
  const [showFull, setShowFull] = useState(false);
  const [appliedAt, setAppliedAt] = useState<string | null>(null);

  useEffect(() => { localStorage.setItem(LS_TEXT, JSON.stringify(text)); }, [text]);
  useEffect(() => { localStorage.setItem(LS_FORMATS, JSON.stringify(formats)); }, [formats]);
  useEffect(() => { localStorage.setItem(LS_UNDO, JSON.stringify(undoStack)); }, [undoStack]);

  const analysis = useMemo(() => analyze(text, formats), [text, formats]);

  const handleApply = () => {
    if (analysis.changes.length === 0) return;
    setUndoStack((s) => [...s, text]);
    setText(analysis.previewText);
    setAppliedAt(new Date().toLocaleTimeString());
  };

  const handleUndo = () => {
    setUndoStack((s) => {
      if (s.length === 0) return s;
      const prev = s[s.length - 1];
      setText(prev);
      return s.slice(0, -1);
    });
  };

  return (
    <>
      <header className="app-header">
        <h1>条款编号重排器</h1>
        <p>支持章 / 节 / 条 / 款 / 项多层编号与交叉引用 · 纯浏览器本地处理，不连接任何后端</p>
      </header>
      <main>
        <div>
          <div className="panel">
            <h2>文档</h2>
            <div className="toolbar">
              <button onClick={() => setText(SAMPLE_DOC)}>载入示例</button>
              <button onClick={() => setText('')}>清空</button>
              <button onClick={handleUndo} disabled={undoStack.length === 0}>
                撤销（可退 {undoStack.length} 步）
              </button>
            </div>
            <textarea
              className="editor"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="在此粘贴含 第X章/第X节/第X条/（X）/1. 编号的文档…"
            />
          </div>
          <div className="panel">
            <h2>编号格式</h2>
            <FormatPanel formats={formats} onChange={setFormats} />
          </div>
        </div>
        <div>
          <div className="panel">
            <h2>问题诊断（跳号 / 重复号 / 删除条款）</h2>
            <IssueList issues={analysis.issues} />
          </div>
          <div className="panel">
            <h2>变更预览</h2>
            <ChangePreview
              changes={analysis.changes}
              previewText={analysis.previewText}
              showFull={showFull}
              onToggleFull={() => setShowFull((v) => !v)}
            />
            <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
              <button
                className="primary"
                onClick={handleApply}
                disabled={analysis.changes.length === 0}
              >
                执行一次性重排（{analysis.changes.length} 处）
              </button>
              {appliedAt && <span className="status-ok">已于 {appliedAt} 应用重排</span>}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

import { useMemo, useState } from 'react';
import { AlignmentInspector } from './components/AlignmentInspector';
import { DocPane } from './components/DocPane';
import { Toolbar } from './components/Toolbar';
import { SAMPLE_EN, SAMPLE_FILE_EN, SAMPLE_FILE_ZH, SAMPLE_ZH } from './data/samples';
import { useReviewState } from './hooks/useReviewState';
import { buildReport, downloadText } from './lib/report';
import { alignmentByParagraph } from './lib/selectors';
import type { Side } from './types';

export default function App() {
  const { state, dispatch, views, summary, zhUnaligned, enUnaligned } = useReviewState();
  const [selected, setSelected] = useState<{ zh: string | null; en: string | null }>({
    zh: null,
    en: null,
  });

  const linkedMap = useMemo(() => alignmentByParagraph(state), [state]);
  const issueCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const view of views) map.set(view.alignment.id, view.openIssues.length);
    return map;
  }, [views]);

  const viewByParagraph = useMemo(() => {
    const map = new Map<string, (typeof views)[number]>();
    for (const view of views) {
      map.set(view.zhId, view);
      map.set(view.enId, view);
    }
    return map;
  }, [views]);

  const currentView =
    (selected.zh && viewByParagraph.get(selected.zh)) ||
    (selected.en && viewByParagraph.get(selected.en)) ||
    null;

  const selectedZh = state.zh.paragraphs.find((p) => p.id === selected.zh) ?? null;
  const selectedEn = state.en.paragraphs.find((p) => p.id === selected.en) ?? null;

  const handleSelect = (side: Side, id: string) => {
    const existing = linkedMap.get(id);
    if (existing) {
      setSelected({ zh: existing.zhId, en: existing.enId });
      return;
    }
    setSelected((prev) => ({ ...prev, [side]: id }));
  };

  const loadSamples = () => {
    dispatch({ type: 'loadDocument', side: 'zh', raw: SAMPLE_ZH, fileName: SAMPLE_FILE_ZH });
    dispatch({ type: 'loadDocument', side: 'en', raw: SAMPLE_EN, fileName: SAMPLE_FILE_EN });
    setSelected({ zh: null, en: null });
  };

  const exportReport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(`contract-review-report-${stamp}.md`, buildReport(state));
  };

  return (
    <div className="app">
      <Toolbar
        summary={summary}
        dispatch={dispatch}
        onLoadSamples={loadSamples}
        onExport={exportReport}
      />
      <main className="layout">
        <DocPane
          side="zh"
          title="中文合同"
          paragraphs={state.zh.paragraphs}
          alignmentByParagraph={linkedMap}
          issueCounts={issueCounts}
          selectedId={selected.zh}
          onSelect={(id) => handleSelect('zh', id)}
          dispatch={dispatch}
        />
        <AlignmentInspector
          selectedZh={selectedZh}
          selectedEn={selectedEn}
          currentView={currentView}
          dispatch={dispatch}
        />
        <DocPane
          side="en"
          title="英文合同"
          paragraphs={state.en.paragraphs}
          alignmentByParagraph={linkedMap}
          issueCounts={issueCounts}
          selectedId={selected.en}
          onSelect={(id) => handleSelect('en', id)}
          dispatch={dispatch}
        />
      </main>
      <footer className="footer">
        中文未对齐 {zhUnaligned.length} 段 · 英文未对齐 {enUnaligned.length} 段 ·
        所有数据仅存储于本机 localStorage，不连接任何后端或云服务。
      </footer>
    </div>
  );
}

import { useRef, useState } from 'react';
import type { Action } from '../lib/reducer';
import type { Alignment, Paragraph, Side } from '../types';
import { readTextFile } from '../lib/file';
import { ParagraphCard } from './ParagraphCard';

interface Props {
  side: Side;
  title: string;
  paragraphs: Paragraph[];
  alignmentByParagraph: Map<string, Alignment>;
  issueCounts: Map<string, number>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  dispatch: React.Dispatch<Action>;
}

export function DocPane({
  side,
  title,
  paragraphs,
  alignmentByParagraph,
  issueCounts,
  selectedId,
  onSelect,
  dispatch,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await readTextFile(file);
    dispatch({ type: 'loadDocument', side, raw: text, fileName: file.name });
  };

  return (
    <section className="pane">
      <header className="pane-head">
        <h2>{title}</h2>
        <div className="pane-actions">
          <button
            type="button"
            className="btn btn-mini"
            onClick={() => fileRef.current?.click()}
          >
            导入文件
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain"
            hidden
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </div>
      </header>

      <div className="card-list">
        {paragraphs.length === 0 && (
          <p className="empty-hint">尚未载入{title}，请导入本地文本文件或粘贴内容。</p>
        )}
        {paragraphs.map((paragraph) => {
          const alignment = alignmentByParagraph.get(paragraph.id);
          return (
            <ParagraphCard
              key={paragraph.id}
              paragraph={paragraph}
              sideLabel={side === 'zh' ? '中文' : '英文'}
              linked={Boolean(alignment)}
              selected={selectedId === paragraph.id}
              openIssueCount={alignment ? issueCounts.get(alignment.id) ?? 0 : 0}
              onSelect={() => onSelect(paragraph.id)}
              onDelete={() =>
                dispatch({ type: 'deleteParagraph', side, paragraphId: paragraph.id })
              }
            />
          );
        })}
      </div>

      <div className="add-box">
        <textarea
          value={draft}
          placeholder={`粘贴或输入新的${title}段落…`}
          rows={3}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          type="button"
          className="btn"
          disabled={!draft.trim()}
          onClick={() => {
            dispatch({ type: 'addParagraph', side, text: draft });
            setDraft('');
          }}
        >
          追加段落
        </button>
      </div>
    </section>
  );
}

import { useState } from 'preact/hooks';
import { saveNote, useStore } from '../lib/store';
import { noteKey } from '../lib/align';

interface NoteEditorProps {
  pairKey: string;
  recordKey: string;
  field: string;
}

export function NoteEditor({ pairKey, recordKey, field }: NoteEditorProps) {
  const key = noteKey(pairKey, recordKey, field);
  const saved = useStore((state) => state.notes[key] ?? '');
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(false);

  if (!editing && saved) {
    return (
      <div class="note-editor">
        <div class="note-saved">📝 {saved}</div>
        <div class="note-actions">
          <button
            onClick={() => {
              setDraft(saved);
              setEditing(true);
            }}
          >
            编辑解释
          </button>
          <button
            onClick={() => {
              saveNote(pairKey, recordKey, field, '');
              setDraft('');
            }}
          >
            清除
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="note-editor">
      <textarea
        aria-label={`为字段 ${field} 的变化填写解释备注`}
        placeholder="为该字段变化填写解释备注（仅保存在本机浏览器）"
        value={draft}
        onInput={(event) => setDraft(event.currentTarget.value)}
      />
      <div class="note-actions">
        <button
          class="primary"
          onClick={() => {
            saveNote(pairKey, recordKey, field, draft);
            setEditing(false);
          }}
        >
          保存备注
        </button>
        {saved && (
          <button
            onClick={() => {
              setDraft(saved);
              setEditing(false);
            }}
          >
            取消
          </button>
        )}
      </div>
    </div>
  );
}

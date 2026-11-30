import { useState } from 'react';
import type { CandidateKey, CsvTable } from '../lib/types';

interface Props {
  left: CsvTable;
  right: CsvTable;
  keys: CandidateKey[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (key: CandidateKey) => void;
  onRemove: (id: string) => void;
}

function ColumnPicker(props: {
  headers: string[];
  selected: string[];
  onToggle: (col: string) => void;
}) {
  return (
    <div className="col-tags picker">
      {props.headers.map((h) => (
        <button
          key={h}
          className={'tag clickable' + (props.selected.includes(h) ? ' active' : '')}
          onClick={() => props.onToggle(h)}
          type="button"
        >
          {h}
        </button>
      ))}
    </div>
  );
}

export default function KeyManager(props: Props) {
  const { left, right, keys, selectedId, onSelect, onAdd, onRemove } = props;
  const [name, setName] = useState('');
  const [leftCols, setLeftCols] = useState<string[]>([]);
  const [rightCols, setRightCols] = useState<string[]>([]);

  const toggle = (list: string[], col: string, set: (v: string[]) => void) => {
    set(list.includes(col) ? list.filter((c) => c !== col) : [...list, col]);
  };

  const canAdd = leftCols.length > 0 && rightCols.length > 0;

  const add = () => {
    if (!canAdd) return;
    const id = `k${Date.now()}`;
    const keyName = name.trim() || `${leftCols.join('+')} ↔ ${rightCols.join('+')}`;
    onAdd({ id, name: keyName, leftColumns: leftCols, rightColumns: rightCols });
    setName('');
    setLeftCols([]);
    setRightCols([]);
  };

  return (
    <div className="key-manager">
      <h2>候选业务主键</h2>
      <div className="key-builder">
        <div className="key-builder-col">
          <div className="src-label">左表列（{left.fileName}）</div>
          <ColumnPicker
            headers={left.headers}
            selected={leftCols}
            onToggle={(c) => toggle(leftCols, c, setLeftCols)}
          />
        </div>
        <div className="key-builder-col">
          <div className="src-label">右表列（{right.fileName}）</div>
          <ColumnPicker
            headers={right.headers}
            selected={rightCols}
            onToggle={(c) => toggle(rightCols, c, setRightCols)}
          />
        </div>
        <div className="key-builder-actions">
          <input placeholder="键名称（可选）" value={name} onChange={(e) => setName(e.target.value)} />
          <button disabled={!canAdd} onClick={add}>
            添加候选键
          </button>
        </div>
      </div>
      {keys.length > 0 && (
        <ul className="key-list">
          {keys.map((k) => (
            <li key={k.id} className={k.id === selectedId ? 'selected' : ''}>
              <button className="key-select" onClick={() => onSelect(k.id)} type="button">
                <strong>{k.name}</strong>
                <span>
                  {k.leftColumns.join(' + ')} ↔ {k.rightColumns.join(' + ')}
                </span>
              </button>
              <button className="key-remove" onClick={() => onRemove(k.id)} title="删除" type="button">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { newDoc, oldDoc, sampleAnnotations } from '../data/sampleData';
import { createAnchor, isAnchorValid } from '../lib/anchor';
import {
  applyMigration,
  assertSingleValidAnchor,
  assignManualAnchor,
  buildMigrationItems,
  markOrphan,
  undoMigration,
} from '../lib/migration';
import { clearState, loadState, saveState } from '../lib/storage';
import type {
  MatchType,
  MigrationItem,
  MigrationSnapshot,
  TextAnchor,
} from '../lib/types';
import { DocumentView } from './DocumentView';

type DocSide = 'old' | 'new';

export function App() {
  const [items, setItems] = useState<MigrationItem[]>(() =>
    buildMigrationItems(oldDoc, newDoc, sampleAnnotations),
  );
  const [snapshots, setSnapshots] = useState<MigrationSnapshot[]>([]);
  const [selectedId, setSelectedId] = useState<string>(
    sampleAnnotations[0]?.id ?? '',
  );
  const [picking, setPicking] = useState(false);
  const [view, setView] = useState<DocSide>('new');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    const persisted = loadState();
    if (persisted) {
      setItems(persisted.items);
      setSnapshots(persisted.snapshots);
      setSelectedId(persisted.items[0]?.annotation.id ?? '');
    }
  }, []);

  useEffect(() => {
    saveState({ items, snapshots, oldDoc, newDoc });
  }, [items, snapshots]);

  const selected = items.find((item) => item.annotation.id === selectedId) ?? null;

  const stats = useMemo(() => {
    const count = (status: string) =>
      items.filter((item) => item.status === status).length;
    return {
      matched: count('matched'),
      migrated: count('migrated'),
      orphan: count('orphan'),
      reverted: count('reverted'),
      total: items.length,
    };
  }, [items]);

  const runMigration = (ids?: string[]) => {
    const result = applyMigration(items, newDoc, ids);
    try {
      assertSingleValidAnchor(result.items, newDoc);
    } catch (error) {
      setNotice((error as Error).message);
      return;
    }
    setItems(result.items);
    setSnapshots((prev) => [...prev, result.snapshot]);
    setNotice(
      ids
        ? `已迁移 ${ids.length} 条批注，可撤销`
        : `批量迁移完成，共 ${result.snapshot.items.length} 条，可撤销`,
    );
  };

  const handleUndo = () => {
    const snapshot = snapshots[snapshots.length - 1];
    if (!snapshot) return;
    setItems((prev) => undoMigration(prev, snapshot));
    setSnapshots((prev) => prev.slice(0, -1));
    setNotice('已撤销最近一次迁移，批注恢复原锚点与状态');
  };

  const handleManualSelect = (anchor: TextAnchor) => {
    const valid = createAnchor(newDoc, { start: anchor.start, end: anchor.end });
    if (!valid || !isAnchorValid(newDoc, valid)) {
      setNotice('选区无效，请在同一段落内重新选择');
      return;
    }
    setItems((prev) =>
      assignManualAnchor(prev, newDoc, selectedId, valid),
    );
    setPicking(false);
    setNotice('已记录人工指定的目标位置，迁移时将绑定该锚点');
  };

  const handleKeepOrphan = () => {
    setItems((prev) => markOrphan(prev, selectedId));
    setNotice('该批注已保留为失效批注，不绑定任何锚点');
  };

  const handleReset = () => {
    clearState();
    const fresh = buildMigrationItems(oldDoc, newDoc, sampleAnnotations);
    setItems(fresh);
    setSnapshots([]);
    setSelectedId(sampleAnnotations[0]?.id ?? '');
    setPicking(false);
    setNotice('已重置为示例数据');
  };

  const highlight =
    selected?.status === 'migrated'
      ? selected.migratedAnchor ?? null
      : (selected?.suggestion?.anchor ?? null);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>批注迁移台</h1>
          <p className="subtitle">
            旧版选区批注 → 新版本自动定位 · 纯本地运行，无后端 / 模型 API / 云存储
          </p>
        </div>
        <div className="toolbar">
          <button
            type="button"
            className="primary"
            onClick={() => runMigration()}
          >
            批量迁移
          </button>
          <button
            type="button"
            onClick={() => selected && runMigration([selected.annotation.id])}
            disabled={!selected || selected.status === 'migrated'}
          >
            仅迁移此条
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={snapshots.length === 0}
          >
            撤销迁移 ({snapshots.length})
          </button>
          <button type="button" onClick={handleReset}>
            重置示例
          </button>
        </div>
      </header>

      <section className="stats-bar">
        <span>总计 {stats.total}</span>
        <span className="status matched">待迁移 {stats.matched}</span>
        <span className="status migrated">已迁移 {stats.migrated}</span>
        <span className="status orphan">失效保留 {stats.orphan}</span>
        <span className="status reverted">已撤销 {stats.reverted}</span>
        {notice && <span className="notice">{notice}</span>}
      </section>

      <main className="app-main">
        <aside className="annotation-panel">
          <div className="panel-title">批注列表（旧版本）</div>
          {items.map((item) => (
            <button
              key={item.annotation.id}
              type="button"
              className={`annotation-card ${item.status} ${
                item.annotation.id === selectedId ? 'selected' : ''
              }`}
              onClick={() => {
                setSelectedId(item.annotation.id);
                setPicking(false);
              }}
            >
              <div className="card-head">
                <span className="card-id">{item.annotation.id}</span>
                <StatusBadge status={item.status} />
              </div>
              <p className="card-body">{item.annotation.body}</p>
              <p className="card-quote">引用：{item.annotation.quote}</p>
              {item.suggestion && (
                <p className="card-confidence">
                  置信度 {(item.suggestion.confidence * 100).toFixed(0)}% ·{' '}
                  {matchTypeLabel(item.suggestion.matchType)}
                </p>
              )}
            </button>
          ))}
        </aside>

        <section className="workspace">
          <div className="doc-tabs">
            <button
              type="button"
              className={view === 'old' ? 'active' : ''}
              onClick={() => setView('old')}
            >
              旧版本 {oldDoc.title}
            </button>
            <button
              type="button"
              className={view === 'new' ? 'active' : ''}
              onClick={() => setView('new')}
            >
              新版本 {newDoc.title}
            </button>
          </div>

          <div className="doc-scroll">
            <DocumentView
              doc={view === 'old' ? oldDoc : newDoc}
              highlightAnchor={
                view === 'new' ? highlight : (selected?.originalAnchor ?? null)
              }
              selectionEnabled={view === 'new' && picking}
              onSelect={handleManualSelect}
            />
          </div>
        </section>

        <aside className="detail-panel">
          {selected && (
            <DetailPanel
              item={selected}
              picking={picking}
              onStartPicking={() => setPicking(true)}
              onCancelPicking={() => setPicking(false)}
              onKeepOrphan={handleKeepOrphan}
            />
          )}
        </aside>
      </main>
    </div>
  );
}

function StatusBadge({ status }: { status: MigrationItem['status'] }) {
  const labels: Record<MigrationItem['status'], string> = {
    pending: '待处理',
    matched: '已定位',
    migrated: '已迁移',
    orphan: '失效保留',
    reverted: '已撤销',
  };
  return <span className={`badge ${status}`}>{labels[status]}</span>;
}

function matchTypeLabel(type: MatchType) {
  const labels = {
    exact: '精确匹配',
    normalized: '归一化匹配',
    fuzzy: '模糊匹配',
    none: '无匹配',
  } as const;
  return labels[type];
}

interface DetailPanelProps {
  item: MigrationItem;
  picking: boolean;
  onStartPicking: () => void;
  onCancelPicking: () => void;
  onKeepOrphan: () => void;
}

function DetailPanel({
  item,
  picking,
  onStartPicking,
  onCancelPicking,
  onKeepOrphan,
}: DetailPanelProps) {
  const suggestion = item.suggestion;
  return (
    <div className="detail-content">
      <div className="panel-title">迁移建议</div>
      <dl className="detail-list">
        <dt>批注作者</dt>
        <dd>{item.annotation.author}</dd>
        <dt>批注内容</dt>
        <dd>{item.annotation.body}</dd>
        <dt>原始引用</dt>
        <dd className="quote-block">{item.annotation.quote}</dd>
        <dt>目标状态</dt>
        <dd>
          <StatusBadge status={item.status} />
        </dd>
      </dl>

      {suggestion && (
        <div className="suggestion-box">
          <div className="suggestion-head">
            <strong>{matchTypeLabel(suggestion.matchType)}</strong>
            <span>
              置信度 {(suggestion.confidence * 100).toFixed(0)}%
            </span>
          </div>
          <ul className="reason-list">
            {suggestion.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="detail-actions">
        {picking ? (
          <button type="button" onClick={onCancelPicking}>
            取消框选
          </button>
        ) : (
          <button type="button" className="secondary" onClick={onStartPicking}>
            手动框选目标
          </button>
        )}
        <button type="button" onClick={onKeepOrphan}>
          保留为失效批注
        </button>
      </div>
      {picking && (
        <p className="picking-hint">
          请在右侧新版本文档中用鼠标选择目标文本（限同一段落内）。
        </p>
      )}
    </div>
  );
}

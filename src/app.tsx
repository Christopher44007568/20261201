import { useMemo } from 'preact/hooks';
import { selectAlignment, setTab, useStore } from './lib/store';
import { ImportPanel } from './components/import-panel';
import { ConflictPanel } from './components/conflict-panel';
import { DiffPanel } from './components/diff-panel';
import { RecordsPanel } from './components/records-panel';
import { SettingsPanel } from './components/settings-panel';
import type { TabId } from './lib/store';

const TAB_LABELS: Record<TabId, string> = {
  import: '导入与轮次',
  conflicts: '重复键冲突',
  diffs: '相邻轮次差异',
  records: '对齐总表',
  settings: '矛盾规则设置',
};

export function App() {
  const tab = useStore((state) => state.tab);
  const rounds = useStore((state) => state.rounds);
  const toast = useStore((state) => state.toast);
  const settings = useStore((state) => state.settings);
  const notes = useStore((state) => state.notes);
  const alignment = useMemo(() => selectAlignment(), [rounds, settings, notes]);
  const unresolvedCount = rounds.reduce(
    (sum, round) =>
      sum + round.duplicateGroups.filter((group) => round.resolutions[group.key] === undefined).length,
    0,
  );

  const tabs: TabId[] = ['import', 'conflicts', 'diffs', 'records', 'settings'];

  return (
    <div>
      <header class="app-header">
        <h1>城市设施巡检快照对齐器</h1>
        <span class="subtitle">多轮 CSV 快照 · 设施编号 × 检查项对齐</span>
        <span class="local-badge" title="所有数据仅保存在当前浏览器 localStorage 中">
          纯本地运行 · 无后端 / 无云存储
        </span>
      </header>
      <nav class="tabs" role="tablist" aria-label="功能模块">
        {tabs.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {TAB_LABELS[id]}
            {id === 'conflicts' && unresolvedCount > 0 && <span class="badge">{unresolvedCount}</span>}
          </button>
        ))}
      </nav>
      <main>
        {tab === 'import' && <ImportPanel />}
        {tab === 'conflicts' && <ConflictPanel />}
        {tab === 'diffs' && <DiffPanel alignment={alignment} />}
        {tab === 'records' && <RecordsPanel alignment={alignment} />}
        {tab === 'settings' && <SettingsPanel />}
      </main>
      {toast && <div class="toast" role="status">{toast}</div>}
    </div>
  );
}

import { useCallback, useMemo, useState } from 'preact/hooks';
import {
  resolveDuplicate,
  setTab,
  undoResolution,
  useStore,
} from '../lib/store';
import { keyLabel } from '../lib/align';
import type { DuplicateGroup, Round } from '../lib/types';

interface FlatConflict {
  round: Round;
  group: DuplicateGroup;
  resolved: boolean;
}

/** 选择态按「轮次 + 键」隔离，避免不同轮次相同对齐键互相串扰 */
function selectorKey(conflict: FlatConflict): string {
  return `${conflict.round.id}::${conflict.group.key}`;
}

export function ConflictPanel() {
  const rounds = useStore((state) => state.rounds);

  const conflicts = useMemo<FlatConflict[]>(
    () =>
      rounds.flatMap((round) =>
        round.duplicateGroups.map((group) => ({
          round,
          group,
          resolved: round.resolutions[group.key] !== undefined,
        })),
      ),
    [rounds],
  );

  const [selected, setSelected] = useState<Record<string, number>>({});
  const selectedIndex = useCallback(
  (conflict: FlatConflict): number => {
      const mapKey = selectorKey(conflict);
      const existing = selected[mapKey];
      if (existing !== undefined) return existing;
      const chosen = conflict.round.resolutions[conflict.group.key];
      if (chosen !== undefined) {
        const idx = conflict.group.rows.findIndex((row) => row.rowIndex === chosen);
        return Math.max(0, idx);
      }
      return 0;
    },
    [selected],
  );

  const moveSelection = useCallback(
    (conflict: FlatConflict, delta: number) => {
      const current = selectedIndex(conflict);
      const next = Math.min(
        conflict.group.rows.length - 1,
        Math.max(0, current + delta),
      );
      setSelected((prev) => ({ ...prev, [selectorKey(conflict)]: next }));
    },
    [selectedIndex],
  );

  const confirm = useCallback(
    (conflict: FlatConflict) => {
      const index = selectedIndex(conflict);
      const row = conflict.group.rows[index];
      resolveDuplicate(conflict.round.id, conflict.group.key, row.rowIndex);
    },
    [selectedIndex],
  );

  const allResolved = conflicts.length > 0 && conflicts.every((conflict) => conflict.resolved);
  const blockedRounds = rounds.filter((round) =>
    round.duplicateGroups.some((group) => round.resolutions[group.key] === undefined),
  );

  const handleGroupKeyDown = useCallback(
    (event: KeyboardEvent, conflict: FlatConflict) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === 'arrowdown' || key === 'arrowup') {
        event.preventDefault();
        moveSelection(conflict, key === 'arrowdown' ? 1 : -1);
      } else if (key === 'enter') {
        event.preventDefault();
        confirm(conflict);
      } else if (key === 'u' && conflict.resolved) {
        event.preventDefault();
        undoResolution(conflict.round.id, conflict.group.key);
      }
    },
    [moveSelection, confirm],
  );

  if (rounds.length === 0) {
    return (
      <div class="empty-state">
        尚未导入快照。
        <div style={{ marginTop: 12 }}>
          <button class="primary" onClick={() => setTab('import')}>
            前往导入
          </button>
        </div>
      </div>
    );
  }

  if (conflicts.length === 0) {
    return (
      <div class="panel">
        <h2>重复键冲突</h2>
        <div class="banner info">所有轮次均未出现同一对齐键重复的记录，自动对齐未被阻止。</div>
      </div>
    );
  }

  return (
    <div>
      <section class="panel">
        <h2>重复键冲突处理</h2>
        <p class="muted">
          同一「设施编号{rounds.some((round) => round.itemColumn) ? ' × 检查项' : ''}」在同一轮中出现多次时，
          系统不会猜测保留哪一行——该轮次将被<strong>阻止自动对齐</strong>，直到你手动确认。
        </p>
        <div class="banner warn">
          <strong>键盘操作：</strong>
          <span class="kbd-hint"><kbd>Tab</kbd> 在冲突组间移动焦点</span>
          <span class="kbd-hint"><kbd>↑</kbd>/<kbd>↓</kbd> 选择候选行</span>
          <span class="kbd-hint"><kbd>Enter</kbd> 确认选择</span>
          <span class="kbd-hint"><kbd>U</kbd> 撤销当前组的确认</span>
          也可直接点击候选行完成确认。
        </div>
        {blockedRounds.length > 0 && (
          <div class="banner danger">
            以下轮次当前阻止自动对齐：{blockedRounds.map((round) => round.name).join('、')}
          </div>
        )}
        {allResolved && (
          <div class="banner info">
            全部冲突已解决，所有轮次恢复自动对齐。
            <button class="primary" style={{ marginLeft: 12 }} onClick={() => setTab('diffs')}>
              查看相邻轮次差异 →
            </button>
          </div>
        )}
      </section>

      {conflicts.map((conflict) => {
        const activeIndex = selectedIndex(conflict);
        const chosenRowIndex = conflict.round.resolutions[conflict.group.key];
        return (
          <section
            key={`${conflict.round.id}:${conflict.group.key}`}
            class={`panel conflict-group ${conflict.resolved ? 'resolved' : ''}`}
            style={{ marginBottom: 18 }}
            tabIndex={-1}
            onKeyDown={(event) => handleGroupKeyDown(event, conflict)}
          >
            <div class="conflict-head">
              <strong>
                {conflict.round.name} · 对齐键 [{keyLabel(conflict.group.keyParts)}] 出现{' '}
                {conflict.group.rows.length} 次
              </strong>
              {conflict.resolved ? (
                <span class="tag added">已确认保留第 {chosenRowIndex} 行</span>
              ) : (
                <span class="tag blocked">未解决 · 阻止对齐</span>
              )}
              <span style={{ marginLeft: 'auto' }}>
                <button
                  disabled={!conflict.resolved}
                  onClick={() => undoResolution(conflict.round.id, conflict.group.key)}
                >
                  撤销确认 (U)
                </button>
              </span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 46 }}>#</th>
                    <th style={{ width: 70 }}>数据行号</th>
                    {conflict.round.headers.map((header) => (
                      <th key={header}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {conflict.group.rows.map((candidate, index) => {
                    const isSelected = index === activeIndex;
                    const isPicked = candidate.rowIndex === chosenRowIndex;
                    return (
                      <tr
                        key={candidate.rowIndex}
                        class={`candidate-row ${isSelected ? 'selected' : ''} ${isPicked ? 'resolved-pick' : ''}`}
                        tabIndex={0}
                        role="button"
                        aria-label={`候选行 ${candidate.rowIndex}，按 Enter 确认`}
                        aria-pressed={isPicked}
                        onFocus={() =>
                          setSelected((prev) => ({ ...prev, [selectorKey(conflict)]: index }))
                        }
                        onClick={() => {
                          setSelected((prev) => ({ ...prev, [selectorKey(conflict)]: index }));
                          resolveDuplicate(
                            conflict.round.id,
                            conflict.group.key,
                            candidate.rowIndex,
                          );
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            resolveDuplicate(
                              conflict.round.id,
                              conflict.group.key,
                              candidate.rowIndex,
                            );
                          }
                        }}
                      >
                        <td>{isPicked ? '✓' : isSelected ? '▸' : ''}</td>
                        <td>{candidate.rowIndex}</td>
                        {conflict.round.headers.map((header) => (
                          <td key={header}>{candidate.values[header] || <span class="muted">空</span>}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 10 }} class="toolbar">
              <button onClick={() => moveSelection(conflict, -1)}>↑ 上一行</button>
              <button onClick={() => moveSelection(conflict, 1)}>下一行 ↓</button>
              <button class="primary" onClick={() => confirm(conflict)}>
                确认所选候选 (Enter)
              </button>
              <span class="muted">未被选中的重复行将不参与自动对齐，但数据仍保留在轮次中。</span>
            </div>
          </section>
        );
      })}
    </div>
  );
}

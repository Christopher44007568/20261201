import { useMemo, useState } from 'preact/hooks';
import { setTab, useStore } from '../lib/store';
import { downloadText, toCsv } from '../lib/csv';
import { keyLabel } from '../lib/align';
import type { AlignmentResult, PairDiff } from '../lib/types';
import { NoteEditor } from './note-editor';

type KindFilter = 'all' | 'added' | 'removed' | 'changed' | 'contradiction';

const KIND_LABEL: Record<PairDiff['kind'], string> = {
  added: '新增',
  removed: '消失',
  changed: '字段变化',
  unchanged: '无变化',
};

interface DiffPanelProps {
  alignment: AlignmentResult;
}

export function DiffPanel({ alignment }: DiffPanelProps) {
  const rounds = useStore((state) => state.rounds);
  const notes = useStore((state) => state.notes);
  const [pairKey, setPairKey] = useState<string>('');
  const [filter, setFilter] = useState<KindFilter>('all');
  const [keyword, setKeyword] = useState('');

  const pairKeys = Object.keys(alignment.pairDiffs);
  const activePairKey = pairKey || pairKeys[0] || '';
  const roundName = (id: string) => rounds.find((round) => round.id === id)?.name ?? id;

  const allDiffs = alignment.pairDiffs[activePairKey] ?? [];
  const diffs = useMemo(() => {
    const word = keyword.trim().toLowerCase();
    return allDiffs.filter((diff) => {
      if (filter === 'contradiction' && !diff.hasContradiction) return false;
      if (filter !== 'all' && filter !== 'contradiction' && diff.kind !== filter) return false;
      if (!word) return true;
      const haystack = [
        keyLabel(diff.keyParts),
        ...diff.fields.map((change) => `${change.field} ${change.prev} ${change.next}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(word);
    });
  }, [allDiffs, filter, keyword]);

  const counts = useMemo(() => {
    const summary = { added: 0, removed: 0, changed: 0, contradiction: 0, unchanged: 0 };
    for (const diff of allDiffs) {
      summary[diff.kind] += 1;
      if (diff.hasContradiction) summary.contradiction += 1;
    }
    return summary;
  }, [allDiffs]);

  if (alignment.blockedRoundIds.length > 0) {
    return (
      <section class="panel">
        <h2>相邻轮次差异</h2>
        <div class="banner danger">
          存在未解决重复键的轮次，自动对齐已被阻止：
          {alignment.blockedRoundIds
            .map((id) => rounds.find((round) => round.id === id)?.name ?? id)
            .join('、')}
          。请先在冲突面板完成候选确认。
        </div>
        <button class="primary" onClick={() => setTab('conflicts')}>
          前往处理重复键冲突
        </button>
      </section>
    );
  }

  if (pairKeys.length === 0) {
    return (
      <div class="empty-state">
        至少需要两个已解除冲突的轮次才能比较相邻差异。
        <div style={{ marginTop: 12 }}>
          <button class="primary" onClick={() => setTab('import')}>
            前往导入
          </button>
        </div>
      </div>
    );
  }

  const exportCurrentPair = () => {
    const [prevId, nextId] = activePairKey.split('->');
    const exportRows = diffs.flatMap((diff) => {
      const base = {
        对齐键: keyLabel(diff.keyParts),
        变化类型: diff.hasContradiction ? `${KIND_LABEL[diff.kind]}（含矛盾）` : KIND_LABEL[diff.kind],
        字段: '',
        上一轮值: '',
        当前轮值: '',
        是否矛盾: '',
        解释备注: '',
      };
      if (diff.kind === 'added' || diff.kind === 'removed' || diff.fields.length === 0) {
        return [base];
      }
      return diff.fields.map((change) => ({
        ...base,
        字段: change.field,
        上一轮值: change.prev,
        当前轮值: change.next,
        是否矛盾: change.contradiction ? '是' : '',
        解释备注: notes[`${activePairKey}||${diff.key}||${change.field}`] ?? '',
      }));
    });
    downloadText(
      `差异_${roundName(prevId)}_vs_${roundName(nextId)}.csv`,
      toCsv(['对齐键', '变化类型', '字段', '上一轮值', '当前轮值', '是否矛盾', '解释备注'], exportRows),
    );
  };

  return (
    <div>
      <section class="panel">
        <h2>相邻轮次差异</h2>
        <div class="pair-tabs" role="tablist" aria-label="选择相邻轮次对">
          {pairKeys.map((key) => {
            const [prevId, nextId] = key.split('->');
            return (
              <button
                key={key}
                aria-pressed={key === activePairKey}
                onClick={() => setPairKey(key)}
              >
                {roundName(prevId)} → {roundName(nextId)}
              </button>
            );
          })}
        </div>
        <div class="summary-grid">
          <div class="summary-card">
            <div class="num">{counts.added}</div>
            <div class="label">新增记录</div>
          </div>
          <div class="summary-card">
            <div class="num">{counts.removed}</div>
            <div class="label">消失记录</div>
          </div>
          <div class="summary-card">
            <div class="num">{counts.changed}</div>
            <div class="label">字段变化记录</div>
          </div>
          <div class="summary-card">
            <div class="num" style={{ color: counts.contradiction ? 'var(--danger)' : undefined }}>
              {counts.contradiction}
            </div>
            <div class="label">相邻轮次矛盾</div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="filters">
          {(['all', 'added', 'removed', 'changed', 'contradiction'] as KindFilter[]).map((value) => (
            <button
              key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              style={filter === value ? { background: 'var(--primary)', color: '#fff', borderColor: 'var(--primary)' } : undefined}
            >
              {
                { all: '全部', added: '新增', removed: '消失', changed: '字段变化', contradiction: '仅矛盾' }[value]
              }
            </button>
          ))}
          <input
            type="search"
            placeholder="搜索对齐键或字段值…"
            value={keyword}
            onInput={(event) => setKeyword(event.currentTarget.value)}
          />
          <button style={{ marginLeft: 'auto' }} onClick={exportCurrentPair}>
            导出当前视图 CSV
          </button>
        </div>

        {diffs.length === 0 ? (
          <div class="empty-state">当前筛选条件下没有记录。</div>
        ) : (
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ minWidth: 160 }}>对齐键（设施编号 / 检查项）</th>
                  <th style={{ width: 110 }}>类型</th>
                  <th style={{ minWidth: 320 }}>字段变化（上一轮 → 当前轮）</th>
                  <th style={{ minWidth: 260 }}>解释备注</th>
                </tr>
              </thead>
              <tbody>
                {diffs.map((diff) => (
                  <DiffRow key={diff.key} diff={diff} pairKey={activePairKey} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function DiffRow({ diff, pairKey }: { diff: PairDiff; pairKey: string }) {
  return (
    <tr>
      <td>
        <strong>{keyLabel(diff.keyParts)}</strong>
        {diff.hasContradiction && (
          <div style={{ marginTop: 4 }}>
            <span class="tag contradiction">相邻轮次矛盾</span>
          </div>
        )}
      </td>
      <td>
        <span class={`tag ${diff.kind}`}>{KIND_LABEL[diff.kind]}</span>
      </td>
      <td>
        {diff.kind === 'added' && <span class="muted">该对齐键仅出现在当前轮次</span>}
        {diff.kind === 'removed' && <span class="muted">该对齐键在当前轮次消失</span>}
        {diff.fields.length === 0 && diff.kind === 'unchanged' && (
          <span class="muted">所有字段保持一致</span>
        )}
        {diff.fields.length > 0 && (
          <table style={{ width: '100%' }}>
            <tbody>
              {diff.fields.map((change) => (
                <tr key={change.field} class={`field-change-row ${change.contradiction ? 'contradiction' : ''}`}>
                  <td style={{ width: 110, border: 'none', padding: '4px 6px' }}>
                    <strong>{change.field}</strong>
                    {change.contradiction && (
                      <div>
                        <span class="tag contradiction">矛盾</span>
                      </div>
                    )}
                  </td>
                  <td style={{ border: 'none', padding: '4px 6px' }}>
                    <span class="value-old">{change.prev || '（空）'}</span>
                    <span style={{ margin: '0 8px' }}>→</span>
                    <span class="value-new">{change.next || '（空）'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </td>
      <td>
        {diff.fields.length > 0 ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {diff.fields.map((change) => (
              <div key={change.field}>
                <div class="muted" style={{ fontSize: 12 }}>
                  {change.field}
                </div>
                <NoteEditor pairKey={pairKey} recordKey={diff.key} field={change.field} />
              </div>
            ))}
          </div>
        ) : (
          <span class="muted">—</span>
        )}
      </td>
    </tr>
  );
}

import { useMemo, useState } from 'preact/hooks';
import { setTab, useStore } from '../lib/store';
import { downloadText, toCsv } from '../lib/csv';
import { keyLabel } from '../lib/align';
import type { AlignmentResult } from '../lib/types';

interface RecordsPanelProps {
  alignment: AlignmentResult;
}

export function RecordsPanel({ alignment }: RecordsPanelProps) {
  const rounds = useStore((state) => state.rounds);
  const [keyword, setKeyword] = useState('');
  const activeRounds = rounds.filter((round) => alignment.activeRoundIds.includes(round.id));

  const allFields = useMemo(
    () => [...new Set(activeRounds.flatMap((round) => round.headers))],
    [activeRounds],
  );

  const records = useMemo(() => {
    const word = keyword.trim().toLowerCase();
    if (!word) return alignment.records;
    return alignment.records.filter((record) => {
      const values = activeRounds
        .map((round) => {
          const row = record.byRound[round.id];
          return row ? allFields.map((field) => row.values[field] ?? '').join(' ') : '';
        })
        .join(' ');
      return `${keyLabel(record.keyParts)} ${values}`.toLowerCase().includes(word);
    });
  }, [alignment.records, keyword, activeRounds, allFields]);

  if (alignment.blockedRoundIds.length > 0) {
    return (
      <section class="panel">
        <h2>对齐总表</h2>
        <div class="banner danger">重复键冲突未全部解决，无法生成对齐总表。</div>
        <button class="primary" onClick={() => setTab('conflicts')}>
          前往处理冲突
        </button>
      </section>
    );
  }

  if (activeRounds.length === 0) {
    return <div class="empty-state">暂无可参与对齐的轮次，请先导入 CSV。</div>;
  }

  const exportTable = () => {
    const headers = ['对齐键', '设施编号', ...(activeRounds[0]?.itemColumn ? ['检查项'] : [])];
    const fieldColumns = allFields.filter(
      (field) =>
        !activeRounds.some((round) => round.idColumn === field || round.itemColumn === field),
    );
    for (const round of activeRounds) {
      for (const field of fieldColumns) headers.push(`${round.name}·${field}`);
    }
    const rows = records.map((record) => {
      const row: Record<string, string> = {
        对齐键: keyLabel(record.keyParts),
        设施编号: record.facilityId,
      };
      if (headers.includes('检查项')) row['检查项'] = record.item ?? '';
      for (const round of activeRounds) {
        const dataRow = record.byRound[round.id];
        for (const field of fieldColumns) {
          row[`${round.name}·${field}`] = dataRow ? dataRow.values[field] ?? '' : '（缺失）';
        }
      }
      return row;
    });
    downloadText('对齐总表.csv', toCsv(headers, rows));
  };

  return (
    <section class="panel">
      <h2>对齐总表（{records.length} 条记录）</h2>
      <p class="muted">
        以「设施编号{activeRounds.some((round) => round.itemColumn) ? ' × 检查项' : ''}」为复合键跨轮次对齐；
        缺失轮次显示为「—」。
      </p>
      <div class="filters">
        <input
          type="search"
          placeholder="搜索编号、检查项或任意字段值…"
          value={keyword}
          onInput={(event) => setKeyword(event.currentTarget.value)}
        />
        <button style={{ marginLeft: 'auto' }} onClick={exportTable}>
          导出对齐总表 CSV
        </button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ minWidth: 150 }}>对齐键</th>
              {activeRounds.map((round) => (
                <th key={round.id} style={{ minWidth: 200 }}>
                  {round.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.key}>
                <td>
                  <strong>{keyLabel(record.keyParts)}</strong>
                  <div class="muted" style={{ fontSize: 12 }}>
                    首次：{roundName(activeRounds, record.firstRoundId)} · 末次：
                    {roundName(activeRounds, record.lastRoundId)}
                  </div>
                </td>
                {activeRounds.map((round) => {
                  const dataRow = record.byRound[round.id];
                  const fields = round.headers.filter(
                    (header) => header !== round.idColumn && header !== round.itemColumn,
                  );
                  return (
                    <td key={round.id}>
                      {dataRow ? (
                        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 10px' }}>
                          {fields.map((field) => (
                            <div style={{ display: 'contents' }} key={field}>
                              <dt class="muted">{field}</dt>
                              <dd style={{ margin: 0 }}>{dataRow.values[field] || '（空）'}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <span class="muted">— 该轮缺失</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function roundName(rounds: { id: string; name: string }[], id: string): string {
  return rounds.find((round) => round.id === id)?.name ?? id;
}

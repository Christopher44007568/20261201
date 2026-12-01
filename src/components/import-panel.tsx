import { useRef, useState } from 'preact/hooks';
import {
  importCsvFile,
  loadSamples,
  moveRound,
  removeRound,
  renameRound,
  resetAll,
  setTab,
  showToast,
  updateKeyColumns,
  useStore,
} from '../lib/store';
import { findEmptyKeyRows, isRoundBlocked } from '../lib/align';

export function ImportPanel() {
  const rounds = useStore((state) => state.rounds);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: FileList | File[]) {
    const csvFiles = [...files].filter(
      (file) => file.name.toLowerCase().endsWith('.csv') || file.type.includes('csv') || file.type === '',
    );
    if (csvFiles.length === 0) {
      showToast('请选择 .csv 文件');
      return;
    }
    setBusy(true);
    let blockedTotal = 0;
    for (const file of csvFiles) {
      try {
        const outcome = await importCsvFile(file);
        blockedTotal += outcome.blocked ? 1 : 0;
        outcome.warnings.forEach((warning) => showToast(warning));
      } catch (error) {
        showToast(`导入 ${file.name} 失败：${(error as Error).message}`);
      }
    }
    setBusy(false);
    if (blockedTotal > 0) {
      showToast(`有 ${blockedTotal} 个轮次存在重复键，已阻止自动对齐，请先处理冲突`);
      setTab('conflicts');
    } else {
      showToast(`成功导入 ${csvFiles.length} 个快照轮次`);
    }
  }

  return (
    <div>
      <section class="panel">
        <h2>导入 CSV 快照</h2>
        <p class="muted">
          所有文件仅在浏览器本地解析，不会上传。首行需为表头；自动识别包含「编号」「检查项」的列作为对齐键，可在下方调整。
          支持一次选择多个文件，按导入顺序作为轮次先后。
        </p>
        <div
          class={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (event.dataTransfer) void handleFiles(event.dataTransfer.files);
          }}
        >
          <div>将一个或多个 CSV 文件拖拽到此处</div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            multiple
            disabled={busy}
            onChange={(event) => {
              if (event.currentTarget.files) void handleFiles(event.currentTarget.files);
              event.currentTarget.value = '';
            }}
          />
          <div style={{ marginTop: 12 }}>
            <button class="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
              {busy ? '正在导入…' : '选择 CSV 文件'}
            </button>
            <button style={{ marginLeft: 10 }} onClick={loadSamples}>
              载入示例数据体验
            </button>
          </div>
        </div>
      </section>

      {rounds.length === 0 ? (
        <div class="empty-state">尚未导入任何轮次。导入后可在此调整轮次顺序、命名与对齐键列。</div>
      ) : (
        <section class="panel">
          <h2>轮次列表（{rounds.length}）</h2>
          {rounds.map((round, index) => {
            const blocked = isRoundBlocked(round);
            const unresolved = round.duplicateGroups.filter(
              (group) => round.resolutions[group.key] === undefined,
            ).length;
            const emptyKeyRows = findEmptyKeyRows(round);
            return (
              <article key={round.id} class={`round-card ${blocked ? 'blocked' : ''}`}>
                <header>
                  <span class="name">
                    第 {index + 1} 轮：
                    <input
                      value={round.name}
                      aria-label="轮次名称"
                      style={{ border: 'none', borderBottom: '1px solid #c4ccd6', width: 180, padding: '2px 4px' }}
                      onChange={(event) => renameRound(round.id, event.currentTarget.value)}
                    />
                  </span>
                  {blocked ? (
                    <span class="tag blocked">阻止自动对齐 · {unresolved} 组重复键未解决</span>
                  ) : (
                    <span class="tag added">可参与自动对齐</span>
                  )}
                  <span style={{ marginLeft: 'auto' }} class="toolbar">
                    <button onClick={() => moveRound(round.id, -1)} disabled={index === 0}>
                      ↑ 前移
                    </button>
                    <button onClick={() => moveRound(round.id, 1)} disabled={index === rounds.length - 1}>
                      后移 ↓
                    </button>
                    <button
                      class="danger"
                      onClick={() => {
                        if (confirm(`确认删除轮次「${round.name}」？`)) removeRound(round.id);
                      }}
                    >
                      删除
                    </button>
                  </span>
                </header>
                <div class="round-meta">
                  <span>来源：{round.fileLabel}</span>
                  <span>数据行：{round.rows.length}</span>
                  <span>列：{round.headers.length}</span>
                  <span>重复键分组：{round.duplicateGroups.length}</span>
                  {emptyKeyRows.length > 0 && (
                    <span style={{ color: 'var(--danger)' }}>
                      设施编号为空的行：{emptyKeyRows.join('、')}（将按空键归并，建议修正源数据）
                    </span>
                  )}
                </div>
                <div class="key-config">
                  <label>
                    设施编号列
                    <select
                      value={round.idColumn}
                      onChange={(event) =>
                        updateKeyColumnsSafe(round.id, event.currentTarget.value, round.itemColumn)
                      }
                    >
                      {round.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    检查项列
                    <select
                      value={round.itemColumn ?? ''}
                      onChange={(event) =>
                        updateKeyColumnsSafe(round.id, round.idColumn, event.currentTarget.value || null)
                      }
                    >
                      <option value="">（不使用，仅按设施编号对齐）</option>
                      {round.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </label>
                  {blocked && (
                    <button class="primary" onClick={() => setTab('conflicts')}>
                      前往处理冲突 →
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          <div style={{ marginTop: 16 }}>
            <button
              class="danger"
              onClick={() => {
                if (confirm('确认清空全部轮次、备注与设置？该操作不可恢复。')) resetAll();
              }}
            >
              清空全部本地数据
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function updateKeyColumnsSafe(roundId: string, idColumn: string, itemColumn: string | null) {
  updateKeyColumns(roundId, idColumn, itemColumn);
}

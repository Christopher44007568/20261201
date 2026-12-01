import { useCallback, useMemo, useRef, useState } from 'react';
import { SettingsPanel } from './components/SettingsPanel';
import { PagePreview } from './components/PagePreview';
import { ManifestPanel } from './components/ManifestPanel';
import { usePagination } from './hooks/usePagination';
import { buildSampleDataset, DEFAULT_SETTINGS, PX_PER_MM } from './constants';
import {
  datasetFromCsv,
  downloadSampleCsv,
  exportManifestCsv,
  exportManifestJson,
  readTextFile,
} from './utils/io';
import type { PageSettings, TableDataset } from './types';

const PIN_COLUMN_WIDTH = 34;

export default function App() {
  const [dataset, setDataset] = useState<TableDataset>(() => buildSampleDataset());
  const [settings, setSettings] = useState<PageSettings>(DEFAULT_SETTINGS);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pinnedRowIds = useMemo(() => new Set(selectedRowIds), [selectedRowIds]);
  const { result } = usePagination(dataset, settings, pinnedRowIds);

  const overflowRowIds = useMemo(() => {
    const ids = new Set<string>();
    for (const block of result.blocks) {
      if (block.overflow) {
        for (const rowId of block.rowIds) {
          ids.add(rowId);
        }
      }
    }
    return ids;
  }, [result.blocks]);

  const handleToggleRow = useCallback((rowId: string, checked: boolean) => {
    setSelectedRowIds((previous) => {
      const next = new Set(previous);
      if (checked) {
        next.add(rowId);
      } else {
        next.delete(rowId);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    setSelectedRowIds(new Set(dataset.rows.map((row) => row.id)));
  }, [dataset.rows]);

  const handleClearPins = useCallback(() => {
    setSelectedRowIds(new Set());
  }, []);

  const handleImport = useCallback(async (file: File) => {
    try {
      const text = await readTextFile(file);
      const next = datasetFromCsv(text);
      setDataset(next);
      setSelectedRowIds(new Set());
      setImportError(null);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'CSV 解析失败');
    }
  }, []);

  const marginsPx = {
    top: settings.marginTopMm * PX_PER_MM,
    bottom: settings.marginBottomMm * PX_PER_MM,
    left: settings.marginLeftMm * PX_PER_MM,
    right: settings.marginRightMm * PX_PER_MM,
  };

  const fitScale = useMemo(() => {
    const columnTotal =
      PIN_COLUMN_WIDTH + dataset.columns.reduce((sum, column) => sum + (column.width ?? 120), 0);
    const usablePageWidth =
      result.pageWidthPx - (settings.marginLeftMm + settings.marginRightMm) * PX_PER_MM;
    return Math.min(1, usablePageWidth / columnTotal);
  }, [dataset.columns, result.pageWidthPx, settings.marginLeftMm, settings.marginRightMm]);

  const tableOverflow = fitScale < 1;

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>长表格跨页拆分预览器</h1>
          <p className="subtitle">纯本地运行 · 按页面高度 / 重复表头 / 分组规则拆分，可打印并导出生成分页清单</p>
        </div>
        <div className="header-actions no-print">
          <button className="btn" onClick={() => fileInputRef.current?.click()}>
            导入 CSV
          </button>
          <button className="btn" onClick={() => downloadSampleCsv(dataset)}>
            下载示例 CSV
          </button>
          <button className="btn" onClick={() => exportManifestCsv(result, dataset)}>
            导出清单 CSV
          </button>
          <button className="btn" onClick={() => exportManifestJson(result)}>
            导出清单 JSON
          </button>
          <button className="btn btn-primary" onClick={() => window.print()}>
            打印 / 另存 PDF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="file-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void handleImport(file);
              }
              event.target.value = '';
            }}
          />
        </div>
      </header>

      <div className="app-body">
        <div className="sidebar-column no-print">
          <SettingsPanel settings={settings} onChange={setSettings} />
          <section className="panel" style={{ marginTop: 16 }}>
            <h2>固定行同页</h2>
            <div className="panel-body">
              <p className="hint">
                勾选需要绑定在一起的行；完全处于勾选集合内的相邻块会合并为固定块，分页时整体移动，绝不跨页。
                同组记录默认也不会被拆到不同页。
              </p>
              <div className="btn-row" style={{ marginBottom: 10 }}>
                <button className="btn" onClick={handleSelectAll}>
                  全选所有行
                </button>
                <button className="btn" onClick={handleClearPins} disabled={selectedRowIds.size === 0}>
                  清除固定
                </button>
              </div>
              <div className="status-line">
                <span className="badge pinned">已选 {selectedRowIds.size} 行</span>
                {overflowRowIds.size > 0 && (
                  <span className="badge warn">{overflowRowIds.size} 行所在块超页</span>
                )}
              </div>
              {importError && <p className="overflow-note">{importError}</p>}
            </div>
          </section>
        </div>

        <main className="preview-area">
          {tableOverflow && (
            <p className="overflow-note no-print">
              表格列总宽超过当前纸张可用宽度，屏幕预览已等比缩小以完整展示；打印时保持原始尺寸，
              建议切换为横向纸张或调小左右页边距。
            </p>
          )}
          {overflowRowIds.size > 0 && (
            <p className="overflow-note no-print">
              存在 {overflowRowIds.size} 行所在的分组/固定块高度超过单页可用高度，已独占页面并以底色标出；
              请缩小字号或页边距，或调整分组与固定规则。
            </p>
          )}
          {result.pages.length === 0 && <div className="panel empty-state">暂无可分页的数据，请导入 CSV。</div>}
          {result.pages.map((page) => (
            <PagePreview
              key={page.index}
              page={page}
              dataset={dataset}
              settings={settings}
              pageWidthPx={result.pageWidthPx}
              pageHeightPx={result.pageHeightPx}
              marginTopPx={marginsPx.top}
              marginBottomPx={marginsPx.bottom}
              marginLeftPx={marginsPx.left}
              marginRightPx={marginsPx.right}
              pinnedRowIds={pinnedRowIds}
              overflowRowIds={overflowRowIds}
              selectedRowIds={selectedRowIds}
              onToggleRow={handleToggleRow}
              scale={fitScale}
            />
          ))}
        </main>

        <div className="no-print">
          <ManifestPanel
          result={result}
          dataset={dataset}
          pinnedCount={selectedRowIds.size}
          overflowCount={overflowRowIds.size}
          />
        </div>
      </div>
    </div>
  );
}

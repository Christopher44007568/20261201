import type { PageSettings, PaginationPage, RowData, TableDataset } from '../types';

interface PagePreviewProps {
  page: PaginationPage;
  dataset: TableDataset;
  settings: PageSettings;
  pageWidthPx: number;
  pageHeightPx: number;
  marginTopPx: number;
  marginBottomPx: number;
  marginLeftPx: number;
  marginRightPx: number;
  pinnedRowIds: ReadonlySet<string>;
  overflowRowIds: ReadonlySet<string>;
  selectedRowIds: ReadonlySet<string>;
  onToggleRow: (rowId: string, checked: boolean) => void;
  scale: number;
}

export function PagePreview({
  page,
  dataset,
  settings,
  pageWidthPx,
  pageHeightPx,
  marginTopPx,
  marginBottomPx,
  marginLeftPx,
  marginRightPx,
  pinnedRowIds,
  overflowRowIds,
  selectedRowIds,
  onToggleRow,
  scale,
}: PagePreviewProps) {
  const rowById = new Map<string, RowData>(dataset.rows.map((row) => [row.id, row]));
  const scaledWidth = pageWidthPx * scale;

  return (
    <div
      className="sheet"
      style={{
        width: `${scaledWidth}px`,
        height: `${pageHeightPx * scale}px`,
      }}
    >
      <div
        style={{
          width: `${pageWidthPx}px`,
          height: `${pageHeightPx}px`,
          padding: `${marginTopPx}px ${marginRightPx}px ${marginBottomPx}px ${marginLeftPx}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontSize: `${settings.fontSizePx}px`,
          lineHeight: settings.lineHeight,
          ['--cell-padding' as string]: `${settings.cellPaddingPx}px`,
        }}
      >
        <table className="page-table">
          <colgroup>
            <col style={{ width: '34px' }} />
            {dataset.columns.map((column) => (
              <col key={column.key} style={column.width ? { width: `${column.width}px` } : undefined} />
            ))}
          </colgroup>
          {settings.repeatHeader && (
            <thead>
              <tr>
                <th className="pin-cell no-print">固定</th>
                {dataset.columns.map((column) => (
                  <th key={column.key}>{column.title}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {page.rowIds.map((rowId) => {
              const row = rowById.get(rowId);
              if (!row) {
                return null;
              }
              const isPinned = pinnedRowIds.has(rowId);
              const isOverflow = overflowRowIds.has(rowId);
              return (
                <tr
                  key={rowId}
                  data-row-id={rowId}
                  data-group-key={row.groupKey}
                  className={[
                    isPinned ? 'row-pinned' : '',
                    isOverflow ? 'row-overflow' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <td className="pin-cell no-print">
                    <input
                      type="checkbox"
                      className="row-select"
                      title="勾选后与其它勾选行固定在同一页"
                      checked={selectedRowIds.has(rowId) || isPinned}
                      onChange={(event) => onToggleRow(rowId, event.target.checked)}
                    />
                  </td>
                  {dataset.columns.map((column) => (
                    <td key={column.key}>{row.cells[column.key] ?? ''}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="sheet-footer">
        第 {page.index + 1} 页 · {page.rowCount} 行
      </div>
    </div>
  );
}

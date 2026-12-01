import type { PaginationResult, TableDataset } from '../types';

interface ManifestPanelProps {
  result: PaginationResult;
  dataset: TableDataset;
  pinnedCount: number;
  overflowCount: number;
}

export function ManifestPanel({
  result,
  dataset,
  pinnedCount,
  overflowCount,
}: ManifestPanelProps) {
  const rowById = new Map(dataset.rows.map((row) => [row.id, row]));

  return (
    <section className="panel">
      <h2>分页清单</h2>
      <div className="panel-body">
        <div className="status-line">
          <span className="badge">共 {result.pages.length} 页</span>
          <span className="badge">{dataset.rows.length} 行</span>
          <span className="badge pinned">{pinnedCount} 行固定同页</span>
          {overflowCount > 0 && <span className="badge warn">{overflowCount} 行超高需处理</span>}
        </div>
        {result.pages.length === 0 && <div className="empty-state">暂无可分页的数据</div>}
        {result.pages.map((page) => (
          <article className="manifest-page" key={page.index}>
            <h3>
              <span>第 {page.index + 1} 页</span>
              <span className="hint">
                {page.rowCount} 行 / 内容 {Math.round(page.contentHeightPx)}px
              </span>
            </h3>
            <dl>
              <dt>行范围</dt>
              <dd>
                {page.ranges.map((range) => (
                  <span className="tag" key={`${range.startRowId}-${range.endRowId}`}>
                    {range.startRowId} – {range.endRowId}
                  </span>
                ))}
              </dd>
              <dt>覆盖分组</dt>
              <dd>
                {page.groups.length > 0 ? (
                  page.groups.map((group) => <span className="tag" key={group}>{group}</span>)
                ) : (
                  <span className="hint">无分组</span>
                )}
              </dd>
              <dt>块明细</dt>
              <dd>
                {page.blocks.map((block) => (
                  <span
                    className={`tag ${block.pinned ? 'pinned' : ''} ${block.overflow ? 'warn' : ''}`}
                    key={block.id}
                  >
                    {block.pinned ? '固定块' : block.kind === 'group' ? '分组块' : '独立块'} ·{' '}
                    {block.rowIds.length} 行
                    {block.overflow ? ' · 超高' : ''}
                  </span>
                ))}
              </dd>
              <dt>首末记录</dt>
              <dd>
                {rowById.get(page.rowIds[0])?.cells.orderNo ?? page.rowIds[0]} →{' '}
                {rowById.get(page.rowIds[page.rowIds.length - 1])?.cells.orderNo ??
                  page.rowIds[page.rowIds.length - 1]}
              </dd>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

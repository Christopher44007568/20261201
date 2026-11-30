import { useState } from 'react';
import type { Table } from '../engine/types';

interface Props {
  title: string;
  table: Table;
  maxRows?: number;
}

export function DataTable({ title, table, maxRows = 20 }: Props) {
  const [expanded, setExpanded] = useState(false);
  if (table.columns.length === 0) {
    return (
      <div className="panel">
        <h2>{title}</h2>
        <div className="empty-hint">暂无数据</div>
      </div>
    );
  }

  const visibleRows = expanded ? table.rows : table.rows.slice(0, maxRows);

  return (
    <div className="panel">
      <h2>
        {title}
        <span className="small" style={{ marginLeft: 8 }}>
          {table.columns.length} 列 · {table.rows.length} 行
        </span>
      </h2>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              {table.columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td>{rowIndex + 1}</td>
                {table.columns.map((column) => (
                  <td key={column} title={row[column] ?? ''}>
                    {row[column] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.rows.length > maxRows && (
        <div style={{ marginTop: 8 }}>
          <button onClick={() => setExpanded((value) => !value)}>
            {expanded ? '收起' : `展开全部 ${table.rows.length} 行`}
          </button>
        </div>
      )}
    </div>
  );
}

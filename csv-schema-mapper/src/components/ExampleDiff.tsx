import type { StepExample } from '../engine/types';

interface Props {
  examples: StepExample[];
  dropped?: boolean;
}

const EMPTY = '∅';

function Cell({ value, kind }: { value: string; kind: 'before' | 'after' }) {
  const text = value === '' ? EMPTY : value;
  return <span className={kind === 'before' ? 'diff-before' : 'diff-after'}>{text}</span>;
}

/**
 * Renders before/after cells side by side for every column involved in an
 * example, highlighting only the cells that actually changed.
 */
export function ExampleDiff({ examples, dropped = false }: Props) {
  if (examples.length === 0) {
    return <div className="small">该行操作未产生内容变化。</div>;
  }

  return (
    <div className="table-scroll">
      <table className="example-table">
        <thead>
          <tr>
            <th>原始行号</th>
            <th>列</th>
            <th>处理前</th>
            <th>处理后</th>
          </tr>
        </thead>
        <tbody>
          {examples.flatMap((example) => {
            const columns = Array.from(
              new Set([...Object.keys(example.before), ...Object.keys(example.after)]),
            );
            const changed = columns.filter((column) => example.before[column] !== example.after[column]);
            const shown = changed.length > 0 ? changed : columns;
            return shown.map((column, columnIndex) => (
              <tr key={`${example.rowIndex}-${column}`}>
                {columnIndex === 0 && (
                  <td rowSpan={shown.length}>
                    #{example.rowIndex + 1}
                    {dropped && <div className="small">已剔除</div>}
                  </td>
                )}
                <td>{column}</td>
                <td>
                  <Cell value={example.before[column] ?? ''} kind="before" />
                </td>
                <td>
                  {dropped && columnIndex === 0 ? (
                    <span className="diff-after">{EMPTY}</span>
                  ) : (
                    <Cell value={example.after[column] ?? ''} kind="after" />
                  )}
                </td>
              </tr>
            ));
          })}
        </tbody>
      </table>
    </div>
  );
}

import type { Change } from '../lib/types';
import { LEVEL_LABEL } from '../lib/types';

export default function ChangePreview({
  changes, previewText, showFull, onToggleFull,
}: {
  changes: Change[];
  previewText: string;
  showFull: boolean;
  onToggleFull: () => void;
}) {
  if (changes.length === 0) {
    return <p className="empty">当前格式下无需变更：所有编号与引用均已规范。</p>;
  }
  return (
    <>
      <p className="summary">
        共 <strong>{changes.length}</strong> 处变更（
        标题 {changes.filter((c) => c.kind === 'heading').length} 处， 引用{' '}
        {changes.filter((c) => c.kind === 'reference').length} 处）
        <button style={{ marginLeft: 12 }} onClick={onToggleFull}>
          {showFull ? '收起全文预览' : '查看全文预览'}
        </button>
      </p>
      <table className="changes">
        <thead>
          <tr>
            <th>类型</th><th>位置</th><th>层级</th><th>原文</th><th></th><th>重排后</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c, i) => (
            <tr key={i}>
              <td><span className={`badge ${c.kind}`}>{c.kind === 'heading' ? '标题' : '引用'}</span></td>
              <td className="pos">第{c.line}行 第{c.column}列</td>
              <td>{LEVEL_LABEL[c.level]}</td>
              <td>{c.before}</td>
              <td className="arrow">→</td>
              <td>{c.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {showFull && <div className="preview-text" style={{ marginTop: 10 }}>{previewText}</div>}
    </>
  );
}

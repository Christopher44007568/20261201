import type { Issue } from '../lib/types';

const KIND_LABEL: Record<Issue['kind'], string> = {
  gap: '跳号',
  duplicate: '重复号',
  disorder: '乱序',
  dangling: '删除条款引用',
};

export default function IssueList({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) {
    return <p className="status-ok">✓ 未发现跳号、重复号或失效引用。</p>;
  }
  return (
    <ul className="issues">
      {issues.map((issue, i) => (
        <li key={i}>
          <span className={`badge ${issue.kind}`}>{KIND_LABEL[issue.kind]}</span>
          <span className="pos">第{issue.line}行 第{issue.column}列</span>
          <span>{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}

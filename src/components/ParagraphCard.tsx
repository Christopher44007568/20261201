import type { Paragraph } from '../types';

interface Props {
  paragraph: Paragraph;
  sideLabel: string;
  linked: boolean;
  selected: boolean;
  openIssueCount: number;
  onSelect: () => void;
  onDelete: () => void;
}

export function ParagraphCard({
  paragraph,
  sideLabel,
  linked,
  selected,
  openIssueCount,
  onSelect,
  onDelete,
}: Props) {
  const classes = [
    'card',
    linked ? 'card-linked' : 'card-unlinked',
    selected ? 'card-selected' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article className={classes} onClick={onSelect}>
      <header className="card-head">
        <span className="card-index">
          {sideLabel} #{paragraph.order + 1}
        </span>
        {linked ? (
          <span className="tag tag-aligned">已对齐</span>
        ) : (
          <span className="tag tag-orphan">未对齐</span>
        )}
        {openIssueCount > 0 && (
          <span className="tag tag-issue">{openIssueCount} 项待处理</span>
        )}
        <button
          type="button"
          className="btn btn-danger btn-mini"
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
          title="删除该段落"
        >
          删除
        </button>
      </header>
      <p className="card-text">{paragraph.text}</p>
    </article>
  );
}

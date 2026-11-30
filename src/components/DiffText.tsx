import { diffText } from "../lib/diff";

interface DiffTextProps {
  before?: string;
  after: string;
}

export function DiffText({ before, after }: DiffTextProps) {
  if (before === undefined) {
    return <>{after}</>;
  }

  return (
    <>
      {diffText(before, after).map((part, index) => {
        if (part.type === "removed") {
          return (
            <del className="diff-token diff-token--removed" key={index}>
              {part.value}
            </del>
          );
        }
        if (part.type === "added") {
          return (
            <ins className="diff-token diff-token--added" key={index}>
              {part.value}
            </ins>
          );
        }
        return <span key={index}>{part.value}</span>;
      })}
    </>
  );
}

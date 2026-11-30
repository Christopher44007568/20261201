import { Finding, FixRecord, TranscriptFile } from "./types.js";

const CTX_RADIUS = 30;

function contextOf(content: string, start: number, end: number): string {
  const from = Math.max(0, start - CTX_RADIUS);
  const to = Math.min(content.length, end + CTX_RADIUS);
  const prefix = from > 0 ? "…" : "";
  const suffix = to < content.length ? "…" : "";
  return prefix + content.slice(from, to).replace(/\n/g, "⏎") + suffix;
}

let fixSeq = 0;
function nextFixId(): string {
  fixSeq += 1;
  return `fix-${Date.now().toString(36)}-${fixSeq}`;
}

/**
 * 对单个文件应用一批修复（按偏移从后往前应用，保证偏移有效）。
 * 仅应用 replacement 与 match 不同的发现；返回修复记录与新内容。
 */
export function applyFixes(
  file: TranscriptFile,
  findings: Finding[]
): { content: string; records: FixRecord[] } {
  const effective = findings
    .filter((f) => f.fileId === file.id && f.replacement !== f.match)
    .sort((a, b) => b.start - a.start || b.end - a.end);

  // 去除重叠（保留先出现/更靠后的高优先级项之外，跳过与已选区间相交的项）
  const chosen: Finding[] = [];
  let lastStart = Infinity;
  for (const f of effective) {
    if (f.end <= lastStart) {
      chosen.push(f);
      lastStart = f.start;
    }
  }

  let content = file.content;
  const records: FixRecord[] = [];
  for (const f of chosen) {
    const beforeCtx = contextOf(content, f.start, f.end);
    const before = content.slice(0, f.start) + f.replacement + content.slice(f.end);
    const afterCtx = contextOf(before, f.start, f.start + f.replacement.length);
    content = before;
    records.push({
      id: nextFixId(),
      fileId: file.id,
      fileName: file.name,
      type: f.type,
      line: f.line,
      beforeContext: beforeCtx,
      beforeMatch: f.match.replace(/\n/g, "⏎"),
      afterContext: afterCtx,
      afterMatch: f.replacement.replace(/\n/g, "⏎") || "（已删除）",
      time: new Date().toISOString(),
    });
  }
  records.reverse();
  return { content, records };
}

import type {
  ChangeKind,
  MergeUnit,
  ThreeWayRow,
  VersionId,
  VersionInput
} from './types';

const KIND_LABEL: Record<ChangeKind, string> = {
  same: '未变',
  modified: '修改',
  moved: '移动',
  'moved-modified': '移动并修改',
  added: '新增',
  deleted: '删除'
};

export function kindLabel(kind: ChangeKind): string {
  return KIND_LABEL[kind];
}

export interface ExportBundle {
  markdown: string;
  notesMarkdown: string;
  html: string;
  json: string;
}

function labelOf(versions: VersionInput[], id: VersionId): string {
  return versions.find((version) => version.id === id)?.label ?? id;
}

function changeSummary(row: ThreeWayRow): string {
  return `${kindLabel(row.change12)} → ${kindLabel(row.change23)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 导出合并稿与注记清单。两者均以合并单元序号 1..N 逐段对应，
 * 组合单元展开其来源行，保证注记能回溯到具体对齐段落。
 */
export function buildExport(
  rows: ThreeWayRow[],
  units: MergeUnit[],
  versions: VersionInput[],
  order: VersionId[]
): ExportBundle {
  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const generatedAt = new Date().toISOString();

  const lines: string[] = ['# 序言合并稿', ''];
  const noteLines: string[] = ['# 合并注记清单', ''];
  const htmlParts: string[] = [
    '<!doctype html>',
    '<html lang="zh-CN"><head><meta charset="utf-8">',
    '<title>序言合并稿</title>',
    '<style>body{font-family:serif;max-width:48em;margin:2em auto;line-height:1.8}',
    '.meta{color:#666;font-size:.9em}.note{border-left:3px solid #888;padding:.2em .8em;margin:.6em 0;color:#444}</style>',
    '</head><body>'
  ];

  const payload = {
    generatedAt,
    versionOrder: order,
    versions: versions.map((version) => ({ id: version.id, label: version.label })),
    units: units.map((unit, index) => {
      const sourceRows = unit.rowIds
        .map((rowId) => rowsById.get(rowId))
        .filter((row): row is ThreeWayRow => row !== undefined)
        .map((row) => ({
          rowId: row.id,
          change12: row.change12,
          change23: row.change23,
          sources: (['v1', 'v2', 'v3'] as VersionId[])
            .filter((version) => row[version] !== null)
            .map((version) => ({
              version,
              label: labelOf(versions, version),
              index: row[version]?.index ?? -1
            }))
        }));
      return {
        seq: index + 1,
        unitId: unit.id,
        text: unit.text,
        note: unit.note,
        sourceRows
      };
    })
  };

  units.forEach((unit, index) => {
    const seq = index + 1;
    lines.push(`## 第 ${seq} 段`);
    lines.push('');
    lines.push(unit.text || '（空段落）');
    lines.push('');
    if (unit.note.trim()) {
      lines.push(`> 注记：${unit.note}`);
      lines.push('');
    }

    noteLines.push(`### 第 ${seq} 段`);
    const sourceRows = unit.rowIds
      .map((rowId) => rowsById.get(rowId))
      .filter((row): row is ThreeWayRow => row !== undefined);
    for (const row of sourceRows) {
      const present = (['v1', 'v2', 'v3'] as VersionId[])
        .filter((version) => row[version] !== null)
        .map((version) => `${labelOf(versions, version)}#${(row[version]?.index ?? 0) + 1}`)
        .join('、');
      noteLines.push(`- 来源：${present || '无'}；变化：${changeSummary(row)}`);
    }
    noteLines.push(`- 注记：${unit.note.trim() || '（无）'}`);
    noteLines.push('');

    htmlParts.push(`<section data-seq="${seq}">`);
    htmlParts.push(`<h2>第 ${seq} 段</h2>`);
    for (const paragraph of unit.text.split(/\n{2,}/).filter((part) => part.trim())) {
      htmlParts.push(`<p>${escapeHtml(paragraph)}</p>`);
    }
    if (!unit.text.trim()) htmlParts.push('<p class="meta">（空段落）</p>');
    if (unit.note.trim()) {
      htmlParts.push(`<p class="note">注记：${escapeHtml(unit.note)}</p>`);
    }
    htmlParts.push('</section>');
  });

  htmlParts.push('</body></html>');

  return {
    markdown: lines.join('\n'),
    notesMarkdown: noteLines.join('\n'),
    html: htmlParts.join('\n'),
    json: JSON.stringify(payload, null, 2)
  };
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

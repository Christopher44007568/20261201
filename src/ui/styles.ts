/** 各 Shadow Root 共用的样式（纯本地 CSS，无外部资源）。 */
export const sharedCss = `
:host {
  --bg: #f5f6f8;
  --panel: #ffffff;
  --ink: #1f2733;
  --muted: #66707f;
  --line: #d9dee6;
  --brand: #2456d6;
  --brand-soft: #e8eefc;
  --danger: #c0392b;
  --danger-soft: #fdecea;
  --warn: #9a6700;
  --warn-soft: #fff4d6;
  --ok: #1e7d4f;
  --ok-soft: #e5f5ec;
  --radius: 10px;
  font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  color: var(--ink);
}
* { box-sizing: border-box; }
.panel {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 16px;
}
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.spacer { flex: 1; }
h1, h2, h3 { margin: 0 0 10px; }
h2 { font-size: 17px; }
h3 { font-size: 14px; color: var(--muted); }
button {
  font: inherit;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  padding: 6px 12px;
  border-radius: 8px;
  cursor: pointer;
}
button:hover { border-color: var(--brand); color: var(--brand); }
button.primary {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}
button.primary:hover { opacity: .9; color: #fff; }
button.danger { color: var(--danger); border-color: #e3b1ab; }
button.danger:hover { background: var(--danger-soft); }
button:disabled { opacity: .45; cursor: not-allowed; }
input, select, textarea {
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 6px 9px;
  background: #fff;
  color: var(--ink);
  min-width: 0;
}
textarea { width: 100%; min-height: 64px; resize: vertical; }
label { font-size: 12px; color: var(--muted); display: grid; gap: 4px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
}
th { color: var(--muted); font-weight: 600; font-size: 12px; }
.badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  border: 1px solid transparent;
}
.badge.draft { background: var(--brand-soft); color: var(--brand); }
.badge.published { background: var(--ok-soft); color: var(--ok); }
.badge.invalid { background: var(--danger-soft); color: var(--danger); }
.badge.error { background: var(--danger-soft); color: var(--danger); }
.badge.warning { background: var(--warn-soft); color: var(--warn); }
.issue {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 6px 0;
  border-bottom: 1px dashed var(--line);
  font-size: 13px;
}
.issue code {
  font-size: 11px;
  background: var(--bg);
  padding: 1px 6px;
  border-radius: 6px;
}
.muted { color: var(--muted); font-size: 12px; }
.mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; }
.grid { display: grid; gap: 12px; }
.grid-2 { grid-template-columns: 1fr 1fr; }
@media (max-width: 860px) { .grid-2 { grid-template-columns: 1fr; } }
dialog {
  border: 1px solid var(--line);
  border-radius: 12px;
  width: min(720px, 92vw);
  max-height: 86vh;
  overflow: auto;
  padding: 20px;
}
dialog::backdrop { background: rgba(20, 28, 42, .42); }
.danger-text { color: var(--danger); }
.ok-text { color: var(--ok); }
`;

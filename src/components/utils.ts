export function escapeHtml(value: string | number | undefined): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function compactId(value: string): string {
  return value.replace(/^GRP-/, '').slice(0, 6).toUpperCase();
}

export function sourceName(source: string): string {
  if (source === 'baseline') return '基线';
  if (source === 'a') return '来源 A';
  if (source === 'b') return '来源 B';
  return source;
}

export function sourceShort(source: string): string {
  if (source === 'baseline') return 'BASE';
  return source.toUpperCase();
}

export function escapeAttribute(value: string | number | undefined): string {
  return escapeHtml(value);
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

export function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return formatDate(iso);
}

export function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase("zh-CN")
    .replace(/[\s，。！？、；：“”‘’（）《》,.!?;:'"()[\]—\-]/g, "");
}

export function sentenceParts(text: string): string[] {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return [];
  const matches = clean.match(/[^。！？!?；;]+[。！？!?；;]?/g);
  return (matches ?? [clean]).map((part) => part.trim()).filter(Boolean);
}

export function similarity(a: string, b: string): number {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (left.includes(right) || right.includes(left)) {
    return 0.82 + (Math.min(left.length, right.length) / Math.max(left.length, right.length)) * 0.14;
  }
  const grams = (value: string): Set<string> => {
    const set = new Set<string>();
    for (let i = 0; i < value.length - 1; i += 1) set.add(value.slice(i, i + 2));
    return set;
  };
  const aGrams = grams(left);
  const bGrams = grams(right);
  let overlap = 0;
  aGrams.forEach((gram) => {
    if (bGrams.has(gram)) overlap += 1;
  });
  const dice = (2 * overlap) / (aGrams.size + bGrams.size || 1);
  const prefix = left.slice(0, 8) === right.slice(0, 8) ? 0.08 : 0;
  return Math.min(0.98, dice + prefix);
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}

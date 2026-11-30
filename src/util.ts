let sequence = 0;

export function uid(prefix = "id"): string {
  sequence += 1;
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}-${sequence}`;
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function formatRef(reference: string): string {
  if (!reference) return "无引用";
  return reference.startsWith("#") ? reference : `#${reference}`;
}

export function normalizeRef(reference: string): string {
  return reference.replace(/^#/, "").trim();
}

export function nowTime(): string {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

export function formatDate(date: string): string {
  if (!date) return "待定";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

export function plural(count: number, unit: string): string {
  return `${count} ${unit}`;
}

export function debounce<T extends (...args: never[]) => void>(
  callback: T,
  wait = 120,
): (...args: Parameters<T>) => void {
  let timer = 0;
  return (...args: Parameters<T>) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => callback(...args), wait);
  };
}

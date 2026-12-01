let counter = 0;

/** 生成紧凑且带前缀的唯一 ID，时间戳兜底保证多次会话不重复。 */
export function makeId(prefix: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

export function resetIdCounter(): void {
  counter = 0;
}

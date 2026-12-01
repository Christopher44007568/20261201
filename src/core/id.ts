let counter = 0;

/** 本地唯一 id，不依赖任何外部服务 */
export function uid(prefix = 'id'): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}_${rand}`;
}

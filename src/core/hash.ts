/**
 * FNV-1a 32 位哈希，输出 8 位十六进制。
 * 纯函数、无随机性、不依赖 crypto，保证任意环境下结果一致。
 */
export function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function contentHash(text: string): string {
  return fnv1a(`doc:${text.length}:${text}`);
}

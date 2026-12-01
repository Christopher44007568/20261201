import { sha256 } from './hash';
import type { JsonValue, LoadedSource } from './types';

export interface ParsedJson {
  value: JsonValue;
  rootType: string;
  rootSummary: string;
}

export function parseJsonText(text: string): JsonValue {
  const cleaned = text.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) throw new Error('内容为空，请粘贴 JSON 或选择文件。');
  try {
    return JSON.parse(cleaned) as JsonValue;
  } catch (error) {
    const detail = error instanceof Error ? error.message : '未知解析错误';
    throw new Error(`JSON 解析失败：${detail}`);
  }
}

export function inspectJson(value: JsonValue): ParsedJson {
  if (Array.isArray(value)) {
    return {
      value,
      rootType: 'array',
      rootSummary: `数组 · ${value.length.toLocaleString('zh-CN')} 项`
    };
  }
  if (value !== null && typeof value === 'object') {
    return {
      value,
      rootType: 'object',
      rootSummary: `对象 · ${Object.keys(value).length.toLocaleString('zh-CN')} 个顶层字段`
    };
  }
  return { value, rootType: typeof value, rootSummary: '标量根节点' };
}

export function encodeText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export async function createLoadedSource(
  name: string,
  text: string,
  format = 'JSON'
): Promise<LoadedSource> {
  const bytes = encodeText(text);
  return {
    name,
    text,
    bytes,
    hash: await sha256(bytes),
    format
  };
}

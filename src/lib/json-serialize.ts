type JsonObject = Record<string, unknown>;

interface SerializeOptions {
  indent?: number;
  maxChars?: number;
}

interface SerializeResult {
  text: string;
  truncated: boolean;
}

type Task =
  | { type: 'text'; value: string }
  | { type: 'value'; value: unknown; depth: number };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function scalarText(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value);
  return 'null';
}

export function serializeJson(value: unknown, options: SerializeOptions = {}): SerializeResult {
  const indent = Math.max(0, Math.min(8, options.indent ?? 0));
  const maxChars = options.maxChars ?? Number.POSITIVE_INFINITY;
  const chunks: string[] = [];
  let length = 0;
  let truncated = false;

  const append = (text: string): boolean => {
    if (length >= maxChars) {
      truncated = true;
      return false;
    }
    if (length + text.length > maxChars) {
      chunks.push(text.slice(0, maxChars - length));
      length = maxChars;
      truncated = true;
      return false;
    }
    chunks.push(text);
    length += text.length;
    return true;
  };

  const tasks: Task[] = [{ type: 'value', value, depth: 0 }];
  while (tasks.length > 0 && !truncated) {
    const task = tasks.pop()!;
    if (task.type === 'text') {
      append(task.value);
      continue;
    }

    const current = task.value;
    if (Array.isArray(current)) {
      if (current.length === 0) {
        append('[]');
        continue;
      }
      const innerPad = indent > 0 ? ' '.repeat((task.depth + 1) * indent) : '';
      const outerPad = indent > 0 ? ' '.repeat(task.depth * indent) : '';
      const forward: Task[] = [{ type: 'text', value: '[' }];
      for (let index = 0; index < current.length; index += 1) {
        if (indent > 0) {
          forward.push({
            type: 'text',
            value: `${index === 0 ? '' : ','}\n${innerPad}`
          });
        } else if (index > 0) {
          forward.push({ type: 'text', value: ',' });
        }
        forward.push({ type: 'value', value: current[index], depth: task.depth + 1 });
      }
      forward.push({
        type: 'text',
        value: indent > 0 ? `\n${outerPad}]` : ']'
      });
      for (let index = forward.length - 1; index >= 0; index -= 1) {
        tasks.push(forward[index]);
      }
      continue;
    }

    if (isObject(current)) {
      const entries = Object.entries(current).filter(([, item]) => item !== undefined);
      if (entries.length === 0) {
        append('{}');
        continue;
      }
      const innerPad = indent > 0 ? ' '.repeat((task.depth + 1) * indent) : '';
      const outerPad = indent > 0 ? ' '.repeat(task.depth * indent) : '';
      const forward: Task[] = [{ type: 'text', value: '{' }];
      for (let index = 0; index < entries.length; index += 1) {
        const [key, item] = entries[index];
        forward.push({
          type: 'text',
          value: indent > 0 ? `${index === 0 ? '' : ','}\n${innerPad}` : index === 0 ? '' : ','
        });
        forward.push({ type: 'text', value: `${JSON.stringify(key)}:${indent > 0 ? ' ' : ''}` });
        forward.push({ type: 'value', value: item, depth: task.depth + 1 });
      }
      forward.push({
        type: 'text',
        value: indent > 0 ? `\n${outerPad}}` : '}'
      });
      for (let index = forward.length - 1; index >= 0; index -= 1) {
        tasks.push(forward[index]);
      }
      continue;
    }

    append(scalarText(current));
  }

  if (truncated) chunks.push('\n… 预览已截断 …');
  return { text: chunks.join(''), truncated };
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const value = bytes / 1024;
    return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} KB`;
  }
  const value = bytes / (1024 * 1024);
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} MB`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value);
}

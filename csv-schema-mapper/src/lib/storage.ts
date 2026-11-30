import { parseConfig, serializeConfig } from '../engine/config';
import type { PipelineConfig } from '../engine/types';

const STORAGE_KEY = 'csv-schema-mapper.config.v1';

/** Save config to the browser's own localStorage; nothing leaves the device. */
export function saveConfigLocal(config: PipelineConfig): void {
  localStorage.setItem(STORAGE_KEY, serializeConfig(config));
}

export function loadConfigLocal(): PipelineConfig | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  return parseConfig(JSON.parse(raw));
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

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('文件读取失败'));
    reader.readAsText(file);
  });
}

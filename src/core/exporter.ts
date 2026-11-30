import { toCsv } from './csv';
import type { BusinessRecord, MappingResult } from './types';

export const EXPORT_FIELDS = [
  '归一_原代码',
  '归一_最终代码',
  '归一_最终名称',
  '归一_状态',
  '归一_候选数',
  '归一_依据',
  '归一_决定方式',
] as const;

const STATUS_LABELS: Record<MappingResult['status'], string> = {
  current: '现行代码',
  mapped: '自动归一',
  ambiguous: '歧义待人工决定',
  unresolved: '无法判定',
  manual: '人工决定',
};

/** 导出 CSV：原始业务列原样保留，追加归一结果列 */
export function exportMappedCsv(
  records: BusinessRecord[],
  results: MappingResult[],
  originalHeaders: string[],
): string {
  const resultByRow = new Map(results.map((result) => [result.rowIndex, result]));
  const headers = [...originalHeaders, ...EXPORT_FIELDS];
  const rows = records.map((record) => {
    const result = resultByRow.get(record.rowIndex);
    const merged: Record<string, string> = { ...record.raw };
    merged['归一_原代码'] = record.originalCode || `（空代码，按名称「${record.name}」匹配）`;
    merged['归一_最终代码'] = result?.finalCode ?? '';
    merged['归一_最终名称'] = result?.finalName ?? '';
    merged['归一_状态'] = result ? STATUS_LABELS[result.status] : '';
    merged['归一_候选数'] = String(result?.candidates.length ?? 0);
    merged['归一_依据'] = (result?.evidence ?? []).map((item) => item.detail).join('；');
    merged['归一_决定方式'] =
      result?.status === 'manual' ? '人工' : result?.status === 'ambiguous' ? '待决定' : '自动';
    return merged;
  });
  return toCsv(headers, rows);

}

/** 导出 JSON：包含每条记录的完整证据链与候选，便于审计 */
export function exportMappedJson(
  records: BusinessRecord[],
  results: MappingResult[],
): string {
  const resultByRow = new Map(results.map((result) => [result.rowIndex, result]));
  const payload = records.map((record) => ({
    rowIndex: record.rowIndex,
    original: record.raw,
    originalCode: record.originalCode,
    mapping: resultByRow.get(record.rowIndex) ?? null,
  }));
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      note: '本文件由浏览器端行政区划代码归一器在本地生成，未经过任何后端服务。',
      records: payload,
    },
    null,
    2,
  );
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

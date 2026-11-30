import type {
  AuditResult,
  ExactGroup,
  FileRecord,
  RetentionRules,
  SameNameGroup,
  ScanSummary,
} from './types';
import { generateCandidates } from './retention';

function byDisplayPath(left: FileRecord, right: FileRecord): number {
  return (
    left.displayPath.localeCompare(right.displayPath, 'zh-CN') ||
    left.key.localeCompare(right.key)
  );
}

export function buildAuditResult(records: FileRecord[], rules: RetentionRules): AuditResult {
  const usable = records.filter((record) => record.status === 'ok');
  const exactMap = new Map<string, FileRecord[]>();
  for (const record of usable) {
    if (!record.fullDigest) continue;
    const group = exactMap.get(record.fullDigest);
    if (group) group.push(record);
    else exactMap.set(record.fullDigest, [record]);
  }

  const exactGroups: ExactGroup[] = [...exactMap.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([digest, files]) => {
      const sorted = [...files].sort(byDisplayPath);
      return {
        id: `exact-${digest.slice(0, 16)}`,
        digest,
        size: sorted[0].size,
        files: sorted,
      };
    })
    .sort((left, right) => left.digest.localeCompare(right.digest));

  const sameNameMap = new Map<string, FileRecord[]>();
  for (const record of usable) {
    if (!record.fullDigest) continue;
    const group = sameNameMap.get(record.name);
    if (group) group.push(record);
    else sameNameMap.set(record.name, [record]);
  }

  const sameNameGroups: SameNameGroup[] = [...sameNameMap.entries()]
    .filter(([, files]) => new Set(files.map((file) => file.fullDigest)).size > 1)
    .map(([name, files]) => ({
      id: `name-${name}`,
      name,
      files: [...files].sort(byDisplayPath),
    }))
    .sort(
      (left, right) =>
        left.name.localeCompare(right.name, 'zh-CN') || left.id.localeCompare(right.id),
    );

  const modifiedFiles = records
    .filter((record) => record.status === 'modified')
    .sort(byDisplayPath);
  const failedFiles = records
    .filter((record) => record.status === 'read-error' || record.status === 'missing')
    .sort(byDisplayPath);
  const { candidates, protectedSkips } = generateCandidates(exactGroups, rules);

  const summary: ScanSummary = {
    totalFiles: records.length,
    totalBytes: usable.reduce((total, record) => total + record.size, 0),
    exactGroups: exactGroups.length,
    exactFiles: exactGroups.reduce((total, group) => total + group.files.length, 0),
    exactReclaimableBytes: exactGroups.reduce(
      (total, group) => total + group.size * (group.files.length - 1),
      0,
    ),
    sameNameGroups: sameNameGroups.length,
    modifiedFiles: modifiedFiles.length,
    failedFiles: failedFiles.length,
  };

  return {
    summary,
    exactGroups,
    sameNameGroups,
    modifiedFiles,
    failedFiles,
    candidates,
    protectedSkips,
    generatedAt: Date.now(),
    rules,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value >= 100 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

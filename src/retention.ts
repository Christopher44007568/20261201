import type {
  CandidateEvidence,
  ExactGroup,
  FileRecord,
  RetentionRules,
} from './types';

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(index + 1).toLocaleLowerCase() : '';
}

function splitValues(value: string): string[] {
  return value
    .split(/[\n,，;；]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeRules(rules: RetentionRules): RetentionRules {
  const extensions = splitValues(rules.protectedExtensions)
    .map((item) => item.replace(/^\*?\./, '').toLocaleLowerCase())
    .filter(Boolean);
  const fragments = splitValues(rules.protectedPathFragments);
  return {
    strategy: rules.strategy,
    protectedExtensions: [...new Set(extensions)].join(', '),
    protectedPathFragments: [...new Set(fragments)].join('\n'),
    minimumCandidateBytes: Math.max(0, Math.floor(rules.minimumCandidateBytes || 0)),
  };
}

function strategyLabel(strategy: RetentionRules['strategy']): string {
  switch (strategy) {
    case 'oldest':
      return '保留修改时间最早的一份';
    case 'newest':
      return '保留修改时间最新的一份';
    case 'shortest-path':
      return '保留路径最短的一份';
    case 'longest-path':
      return '保留路径最长的一份';
  }
}

function chooseKeeper(files: FileRecord[], rules: RetentionRules): FileRecord {
  const sorted = [...files].sort((left, right) => {
    if (rules.strategy === 'oldest' || rules.strategy === 'newest') {
      const direction = rules.strategy === 'oldest' ? 1 : -1;
      const time = (left.lastModified - right.lastModified) * direction;
      if (time !== 0) return time;
    } else {
      const direction = rules.strategy === 'shortest-path' ? 1 : -1;
      const length = (left.displayPath.length - right.displayPath.length) * direction;
      if (length !== 0) return length;
    }
    return (
      left.displayPath.localeCompare(right.displayPath, 'zh-CN') ||
      left.key.localeCompare(right.key)
    );
  });
  return sorted[0];
}

function protectedReason(record: FileRecord, rules: RetentionRules): string | null {
  const extension = extensionOf(record.name);
  const protectedExtensions = splitValues(rules.protectedExtensions).map((item) =>
    item.replace(/^\*?\./, '').toLocaleLowerCase(),
  );
  if (extension && protectedExtensions.includes(extension)) {
    return `命中受保护扩展名 .${extension}`;
  }
  const fragments = splitValues(rules.protectedPathFragments);
  const match = fragments.find((fragment) => record.displayPath.includes(fragment));
  return match ? `路径命中保护片段“${match}”` : null;
}

export function generateCandidates(
  groups: ExactGroup[],
  rules: RetentionRules,
): { candidates: CandidateEvidence[]; protectedSkips: CandidateEvidence[] } {
  const normalized = normalizeRules(rules);
  const candidates: CandidateEvidence[] = [];
  const protectedSkips: CandidateEvidence[] = [];
  const rule = strategyLabel(normalized.strategy);

  for (const group of groups) {
    const keeper = chooseKeeper(group.files, normalized);
    for (const record of group.files) {
      if (record.key === keeper.key) continue;
      const evidence: CandidateEvidence = {
        candidate: record,
        keeper,
        groupId: group.id,
        digest: group.digest,
        rule,
        protectedReason: protectedReason(record, normalized),
      };
      if (record.size < normalized.minimumCandidateBytes) {
        protectedSkips.push({
          ...evidence,
          protectedReason: `小于 ${normalized.minimumCandidateBytes} 字节阈值`,
        });
      } else if (evidence.protectedReason) {
        protectedSkips.push(evidence);
      } else {
        candidates.push(evidence);
      }
    }
  }

  const sortEvidence = (left: CandidateEvidence, right: CandidateEvidence) =>
    left.groupId.localeCompare(right.groupId) ||
    left.candidate.displayPath.localeCompare(right.candidate.displayPath, 'zh-CN');
  return {
    candidates: candidates.sort(sortEvidence),
    protectedSkips: protectedSkips.sort(sortEvidence),
  };
}

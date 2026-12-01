import type { ExtractionRule } from '../types.js';

const STORAGE_KEY = 'rule-workbench.rules.v1';

/**
 * Rule persistence uses browser localStorage only: no backend,
 * no model API, no cloud storage and no account integration.
 * Corpus text is deliberately never persisted.
 */
export function loadRules(): ExtractionRule[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isRule);
  } catch {
    return [];
  }
}

export function saveRules(rules: ExtractionRule[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
}

export function clearRules(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

function isRule(value: unknown): value is ExtractionRule {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.label === 'string' &&
    (candidate.type === 'keyword' || candidate.type === 'regex') &&
    typeof candidate.pattern === 'string'
  );
}

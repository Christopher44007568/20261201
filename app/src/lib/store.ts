import { writable } from 'svelte/store';
import type {
  ContractDoc,
  FieldKey,
  FieldRow,
  Hit,
  ReviewStatus,
  Rule
} from './types';
import { loadJson, saveJson, uid } from './storage';
import { buildSampleDoc, DEFAULT_RULES } from '../data/sample';
import { compileRule, runRules } from './engine';
import { recalcAll, recalcSectionRangeChange, refreshFingerprint } from './merge';
import { buildFieldRows } from './fields';

const CONTENT_KEYS: (keyof Rule)[] = [
  'name',
  'enabled',
  'priority',
  'fieldKey',
  'matchMode',
  'patterns',
  'captureGroup',
  'context'
];

function sameRuleContent(a: Rule, b: Rule): boolean {
  return CONTENT_KEYS.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

interface AppState {
  doc: ContractDoc;
  rules: Rule[];
  hits: Hit[];
  manualOverrides: [FieldKey, FieldRow][];
  lastAffectedSections: number[] | null;
  compileErrors: { ruleId: string; ruleName: string; errors: string[] }[];
}

const initialDoc = loadJson<ContractDoc | null>('doc', null) ?? buildSampleDoc();
const initialRules = loadJson<Rule[]>('rules', DEFAULT_RULES);
const initialHits = runRules(initialDoc, initialRules);

const state: AppState = {
  doc: initialDoc,
  rules: initialRules,
  hits: initialHits.hits,
  manualOverrides: loadJson<[FieldKey, FieldRow][]>('manualOverrides', []),
  lastAffectedSections: null,
  compileErrors: initialHits.compileErrors
};

export const appStore = writable<AppState>(state);

function persist(current: AppState): void {
  saveJson('doc', current.doc);
  saveJson('rules', current.rules);
  saveJson('manualOverrides', current.manualOverrides);
}

appStore.subscribe((current) => {
  current.compileErrors = current.rules
    .filter((rule) => rule.enabled)
    .map(compileRule)
    .filter((rule) => rule.compileErrors.length > 0)
    .map((rule) => ({ ruleId: rule.id, ruleName: rule.name, errors: rule.compileErrors }));
  persist(current);
});

function recalcFull(current: AppState): void {
  const result = recalcAll(current.doc, current.rules, current.hits);
  current.hits = result.hits;
  current.compileErrors = result.compileErrors;
  current.lastAffectedSections = null;
}

export function replaceContract(doc: ContractDoc): void {
  appStore.update((current) => {
    current.doc = doc;
    current.lastAffectedSections = null;
    recalcFull(current);
    return current;
  });
}

export function addRule(rule: Omit<Rule, 'id' | 'createdAt' | 'updatedAt'>): void {
  appStore.update((current) => {
    const stamp = Date.now();
    current.rules = [
      ...current.rules,
      { ...rule, id: uid('rule'), createdAt: stamp, updatedAt: stamp }
    ];
    recalcFull(current);
    return current;
  });
}

export function updateRule(id: string, patch: Partial<Rule>): void {
  appStore.update((current) => {
    const index = current.rules.findIndex((rule) => rule.id === id);
    if (index < 0) return current;
    const previous = current.rules[index];
    const next: Rule = { ...previous, ...patch, updatedAt: Date.now() };
    current.rules = current.rules.map((rule) => (rule.id === id ? next : rule));

    const rangeChanged =
      JSON.stringify(previous.sectionRange) !== JSON.stringify(next.sectionRange);
    const onlyRangeChanged = rangeChanged && sameRuleContent(previous, next);

    if (onlyRangeChanged) {
      const result = recalcSectionRangeChange(
        current.doc,
        current.rules,
        next,
        previous.sectionRange,
        current.hits
      );
      current.hits = result.hits;
      current.lastAffectedSections = result.affectedSections;
    } else {
      recalcFull(current);
    }
    return current;
  });
}

export function deleteRule(id: string): void {
  appStore.update((current) => {
    current.rules = current.rules.filter((rule) => rule.id !== id);
    recalcFull(current);
    return current;
  });
}

export function setHitStatus(hitId: string, status: ReviewStatus): void {
  appStore.update((current) => {
    current.hits = current.hits.map((hit) =>
      hit.id === hitId ? { ...hit, status } : hit
    );
    return current;
  });
}

export function editHitValue(hitId: string, value: string): void {
  appStore.update((current) => {
    current.hits = current.hits.map((hit) =>
      hit.id === hitId
        ? refreshFingerprint({ ...hit, editedValue: value === hit.value ? null : value })
        : hit
    );
    return current;
  });
}

export function editHitNote(hitId: string, note: string): void {
  appStore.update((current) => {
    current.hits = current.hits.map((hit) => (hit.id === hitId ? { ...hit, note } : hit));
    return current;
  });
}

export function applyHitToField(hitId: string): void {
  appStore.update((current) => {
    const hit = current.hits.find((item) => item.id === hitId);
    if (!hit) return current;
    const row: FieldRow = {
      fieldKey: hit.fieldKey,
      hitId: hit.id,
      value: hit.editedValue ?? hit.value,
      status: hit.status,
      sourceRuleId: hit.winnerRuleId,
      sectionIndex: hit.sectionIndex,
      manuallySet: true
    };
    const map = new Map(current.manualOverrides);
    map.set(hit.fieldKey, row);
    current.manualOverrides = [...map.entries()];
    return current;
  });
}

export function clearManualField(fieldKey: FieldKey): void {
  appStore.update((current) => {
    const map = new Map(current.manualOverrides);
    map.delete(fieldKey);
    current.manualOverrides = [...map.entries()];
    return current;
  });
}

export function resetAll(): void {
  appStore.update((current) => {
    current.doc = buildSampleDoc();
    current.rules = DEFAULT_RULES.map((rule) => ({ ...rule }));
    current.manualOverrides = [];
    current.lastAffectedSections = null;
    const result = runRules(current.doc, current.rules);
    current.hits = result.hits;
    current.compileErrors = result.compileErrors;
    return current;
  });
}

export function selectFieldRows(stateValue: AppState): FieldRow[] {
  return buildFieldRows(stateValue.hits, new Map(stateValue.manualOverrides));
}

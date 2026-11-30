import type {
  DecisionStore,
  FieldSelection,
  KeyMapping,
  MappingRegroupResult,
  RecordGroup,
  SourceId,
  SourceRecord,
  StaleDecision,
} from '../types';
import { fieldById } from '../data/schema';

const SOURCE_ORDER: SourceId[] = ['baseline', 'a', 'b'];

export function normalizeKeyValue(value: string | undefined): string {
  return (value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('zh-CN');
}

function sourceKeyField(
  mapping: KeyMapping,
  partIndex: number,
  source: SourceId,
): string {
  const part = mapping.parts[partIndex];
  if (!part) return '';
  if (source === 'baseline') return part.baselineField;
  return source === 'a' ? part.aField : part.bField;
}

export function groupIdFromMembership(membership: string): string {
  let hash = 2166136261;
  for (let index = 0; index < membership.length; index += 1) {
    hash ^= membership.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `GRP-${(hash >>> 0).toString(16).padStart(8, '0').toUpperCase()}`;
}

export function groupByMapping(
  records: SourceRecord[],
  mapping: KeyMapping,
): RecordGroup[] {
  if (mapping.parts.length === 0) return [];

  const buckets = new Map<string, { keyValues: string[]; records: SourceRecord[] }>();
  records.forEach((record) => {
    const keyValues = mapping.parts.map((_, partIndex) => {
      const field = sourceKeyField(mapping, partIndex, record.source);
      return record.keys[field] ?? '∅';
    });
    const signature = keyValues.map(normalizeKeyValue).join('\u001f');
    const bucket = buckets.get(signature) ?? { keyValues, records: [] };
    bucket.records.push(record);
    buckets.set(signature, bucket);
  });

  return [...buckets.values()]
    .map(({ keyValues, records: groupRecords }) => {
      const sorted = [...groupRecords].sort((left, right) =>
        left.id.localeCompare(right.id),
      );
      const membership = sorted.map((record) => record.id).join('|');
      return {
        id: groupIdFromMembership(membership),
        membership,
        keyValues,
        baseline: sorted.filter((record) => record.source === 'baseline'),
        a: sorted.filter((record) => record.source === 'a'),
        b: sorted.filter((record) => record.source === 'b'),
        allRecords: sorted,
      };
    })
    .sort((left, right) => {
      const leftKey = left.keyValues.join(' / ');
      const rightKey = right.keyValues.join(' / ');
      return leftKey.localeCompare(rightKey, 'zh-CN');
    });
}

function countSelections(decisions: DecisionStore, membership: string): number {
  return Object.keys(decisions[membership] ?? {}).length;
}

function mappingSignature(mapping: KeyMapping): string {
  return mapping.parts
    .map(
      (part) =>
        `${part.id}:${part.baselineField}/${part.aField}/${part.bField}`,
    )
    .join('|');
}

function recordIdFromOption(optionId: string): string {
  return optionId.split('::')[0] ?? optionId;
}

export function regroupWithDecisions(
  records: SourceRecord[],
  mapping: KeyMapping,
  previousGroups: RecordGroup[],
  decisions: DecisionStore,
  previousStale: StaleDecision[] = [],
  previousMapping?: KeyMapping,
): MappingRegroupResult {
  const groups = groupByMapping(records, mapping);
  const currentMemberships = new Set(groups.map((group) => group.membership));
  const previousByMembership = new Map(
    previousGroups.map((group) => [group.membership, group]),
  );
  const groupByRecordId = new Map<string, RecordGroup>();
  groups.forEach((group) => {
    group.allRecords.forEach((record) =>
      groupByRecordId.set(record.id, group),
    );
  });
  const mappingChanged =
    Boolean(previousMapping) &&
    mappingSignature(previousMapping as KeyMapping) !== mappingSignature(mapping);
  const retained: DecisionStore = {};
  const newStale: StaleDecision[] = [];
  let preserved = 0;
  let invalidated = 0;

  Object.entries(decisions).forEach(([membership, groupDecisions]) => {
    if (!mappingChanged && currentMemberships.has(membership)) {
      retained[membership] = groupDecisions;
      preserved += Object.keys(groupDecisions).length;
      return;
    }

    const previousGroup = previousByMembership.get(membership);
    Object.entries(groupDecisions).forEach(([fieldId, selection]) => {
      const field = fieldById(fieldId);
      let reason = '';

      if (mappingChanged && field?.keyDependent) {
        reason =
          '该字段的引用有效性依赖业务主键上下文，主键映射变化后需要重新确认。';
      } else {
        const targetGroups = [
          ...new Set(
            selection.optionIds
              .map((id) => groupByRecordId.get(recordIdFromOption(id)))
              .filter((group): group is RecordGroup => Boolean(group)),
          ),
        ];
        if (targetGroups.length === 1) {
          const target = targetGroups[0];
          const targetDecisions = retained[target.membership] ?? {};
          if (!targetDecisions[fieldId]) {
            targetDecisions[fieldId] = selection;
            retained[target.membership] = targetDecisions;
            preserved += 1;
            return;
          }
          reason = '迁移后目标合并组已存在同字段选择，原选择未覆盖。';
        } else if (targetGroups.length > 1) {
          reason = '原选择涉及的来源记录在主键变化后分属不同合并组。';
        } else if (!previousGroup) {
          reason = '原合并组已失效。';
        } else {
          reason = '主键映射变化后，所选来源记录未进入任何有效合并组。';
        }
      }

      invalidated += 1;
      newStale.push({
        membership,
        keyValues: previousGroup?.keyValues ?? [],
        fieldId,
        optionIds: selection.optionIds,
        reason,
      });
    });

  });

  const staleIndex = new Set<string>();
  const staleDecisions = [...previousStale, ...newStale].filter((item) => {
    const key = `${item.membership}::${item.fieldId}`;
    if (staleIndex.has(key)) return false;
    staleIndex.add(key);
    return true;
  });

  return {
    groups,
    decisions: retained,
    staleDecisions,
    preserved,
    invalidated,
  };
}

export function moveDecisionsToGroup(
  decisions: DecisionStore,
  from: string,
  to: string,
): DecisionStore {
  if (from === to || !decisions[from]) return decisions;
  return { ...decisions, [to]: decisions[from] };
}

export function countConfirmedFields(decisions: DecisionStore): number {
  return Object.values(decisions).reduce(
    (total, group) => total + Object.keys(group).length,
    0,
  );
}

export function countSelectionsForGroup(
  decisions: DecisionStore,
  membership: string,
): number {
  return countSelections(decisions, membership);
}

export function cloneSelections(
  selections: Record<string, FieldSelection>,
): Record<string, FieldSelection> {
  return Object.fromEntries(
    Object.entries(selections).map(([fieldId, selection]) => [
      fieldId,
      { ...selection, optionIds: [...selection.optionIds] },
    ]),
  );
}

export function sourceOrder(): SourceId[] {
  return [...SOURCE_ORDER];
}

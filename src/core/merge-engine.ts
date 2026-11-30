import type {
  DecisionStore,
  DerivedDefinition,
  FieldConflict,
  FieldDefinition,
  FieldResolution,
  FieldSelection,
  GroupDecisions,
  GroupEvaluation,
  RecordGroup,
  SourceOption,
  SourceRecord,
} from '../types';
import { recordFieldPath, recordLocation } from '../data/demo-data';
import {
  DERIVED_DEFINITIONS,
  FIELD_DEFINITIONS,
  fieldById,
  lookupReference,
} from '../data/schema';

export interface OptionAvailability {
  allowed: boolean;
  reasons: string[];
}

export interface SelectionResult {
  decisions: DecisionStore;
  accepted: boolean;
  message: string;
  affectedFieldIds: string[];
}

function fieldValues(record: SourceRecord, fieldId: string) {
  const value = record.fields[fieldId];
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function optionId(
  record: SourceRecord,
  fieldId: string,
  valueIndex: number,
): string {
  return `${record.id}::${fieldId}::${valueIndex}`;
}

export function optionsForRecord(
  record: SourceRecord,
  fieldId: string,
): SourceOption[] {
  return fieldValues(record, fieldId).map((value, valueIndex) => ({
    id: optionId(record, fieldId, valueIndex),
    fieldId,
    record,
    value: value.value,
    ref: value.ref,
    lookup: value.lookup,
    valueIndex,
    location: recordLocation(record),
    fieldPath: `${recordFieldPath(record, fieldId)}${
      Array.isArray(record.fields[fieldId]) ? `[${valueIndex}]` : ''
    }`,
  }));
}

export function optionsForGroup(
  group: RecordGroup,
  fieldId: string,
): SourceOption[] {
  return group.allRecords.flatMap((record) => optionsForRecord(record, fieldId));
}

export function selectedOptions(
  group: RecordGroup,
  fieldId: string,
  decisions: DecisionStore,
): SourceOption[] {
  const selection = decisions[group.membership]?.[fieldId];
  if (!selection) return [];
  const options = optionsForGroup(group, fieldId);
  return selection.optionIds
    .map((id) => options.find((option) => option.id === id))
    .filter((option): option is SourceOption => Boolean(option));
}

export function groupRegion(group: RecordGroup): string | undefined {
  const regions = new Set<string>();
  group.baseline.forEach((record) => {
    const region = record.keys.region ?? record.keys.area ?? record.keys.zone;
    if (region) regions.add(region);
  });
  if (regions.size === 1) return [...regions][0];
  if (regions.size > 1) return undefined;

  group.allRecords.forEach((record) => {
    const region = record.keys.region ?? record.keys.area ?? record.keys.zone;
    if (region) regions.add(region);
  });
  return regions.size === 1 ? [...regions][0] : undefined;
}

export function referenceIssue(
  group: RecordGroup,
  option: SourceOption,
): string | null {
  if (!option.lookup) return null;
  const reference = lookupReference(option.lookup, option.ref);
  if (!reference) {
    return `引用 ${option.ref ?? '∅'} 在本地${option.lookup === 'address' ? '地址簿' : '人员目录'}中不存在`;
  }
  if (reference.region === '*') return null;
  const region = groupRegion(group);
  if (!region) return '当前合并组无法确定唯一区域，引用无法校验';
  if (reference.region !== region) {
    return `${reference.id} 属于${reference.region}，与当前组区域「${region}」不一致`;
  }
  return null;
}

function coherenceKeyMatches(
  left: FieldDefinition,
  right: FieldDefinition,
): boolean {
  return Boolean(
    left.coherenceKey &&
      right.coherenceKey &&
      left.coherenceKey === right.coherenceKey &&
      left.conflictGroup === right.conflictGroup,
  );
}

export function optionAvailability(
  group: RecordGroup,
  field: FieldDefinition,
  option: SourceOption,
  decisions: DecisionStore,
): OptionAvailability {
  const reasons: string[] = [];
  const refIssue = referenceIssue(group, option);
  if (refIssue) reasons.push(refIssue);

  if (field.coherenceKey) {
    FIELD_DEFINITIONS.filter((candidate) =>
      coherenceKeyMatches(field, candidate),
    ).forEach((otherField) => {
      const otherOptions = selectedOptions(
        group,
        otherField.id,
        decisions,
      );
      otherOptions.forEach((otherOption) => {
        const expected = option.record.relations[field.coherenceKey ?? ''];
        const actual = otherOption.record.relations[field.coherenceKey ?? ''];
        if (!expected || !actual || expected !== actual) {
          reasons.push(
            `与已选「${otherField.label}」的引用关系冲突（${expected || '∅'} ≠ ${actual || '∅'}）`,
          );
        }
      });
    });
  }

  return { allowed: reasons.length === 0, reasons: [...new Set(reasons)] };
}

export function applyOptionSelection(
  group: RecordGroup,
  fieldId: string,
  selectedOptionId: string,
  decisions: DecisionStore,
  now = new Date().toISOString(),
): SelectionResult {
  const field = fieldById(fieldId);
  const option = optionsForGroup(group, fieldId).find(
    (candidate) => candidate.id === selectedOptionId,
  );
  if (!field || !option) {
    return {
      decisions,
      accepted: false,
      message: '候选值不存在或已不在当前合并组。',
      affectedFieldIds: [],
    };
  }

  const availability = optionAvailability(group, field, option, decisions);
  if (!availability.allowed) {
    return {
      decisions,
      accepted: false,
      message: availability.reasons.join('；'),
      affectedFieldIds: [],
    };
  }

  const groupDecisions: GroupDecisions = decisions[group.membership] ?? {};
  const current = groupDecisions[fieldId];
  let optionIds: string[];

  if (field.type === 'multi') {
    optionIds = current?.optionIds.includes(selectedOptionId)
      ? current.optionIds.filter((id) => id !== selectedOptionId)
      : [...(current?.optionIds ?? []), selectedOptionId];
  } else {
    optionIds = [selectedOptionId];
  }

  const nextGroupDecisions = { ...groupDecisions };
  if (optionIds.length === 0) {
    delete nextGroupDecisions[fieldId];
  } else {
    nextGroupDecisions[fieldId] = {
      fieldId,
      optionIds,
      confirmedAt: now,
    };
  }

  return {
    decisions: {
      ...decisions,
      [group.membership]: nextGroupDecisions,
    },
    accepted: true,
    message:
      field.type === 'multi' && optionIds.length > 0
        ? '已更新多值字段选择。'
        : '已确认字段选源；其他字段保持不变。',
    affectedFieldIds: [fieldId],
  };
}

export function clearFieldSelection(
  group: RecordGroup,
  fieldId: string,
  decisions: DecisionStore,
): SelectionResult {
  const groupDecisions = decisions[group.membership] ?? {};
  if (!groupDecisions[fieldId]) {
    return {
      decisions,
      accepted: true,
      message: '该字段尚未选择来源。',
      affectedFieldIds: [],
    };
  }
  const nextGroupDecisions = { ...groupDecisions };
  delete nextGroupDecisions[fieldId];
  return {
    decisions: {
      ...decisions,
      [group.membership]: nextGroupDecisions,
    },
    accepted: true,
    message: `已撤销「${fieldById(fieldId)?.label ?? fieldId}」；其他已确认字段保持不变。`,
    affectedFieldIds: [fieldId],
  };
}

function evaluateField(
  group: RecordGroup,
  field: FieldDefinition,
  decisions: DecisionStore,
): FieldResolution {
  const selection = decisions[group.membership]?.[field.id];
  const currentOptions = selectedOptions(group, field.id, decisions);
  const issues: string[] = [];

  if (selection && currentOptions.length !== selection.optionIds.length) {
    issues.push('部分已选来源已不在当前合并组，需重新选源');
  }
  if (selection && field.type !== 'multi' && selection.optionIds.length > 1) {
    issues.push('单值字段包含多个已确认值');
  }
  currentOptions.forEach((option) => {
    const refIssue = referenceIssue(group, option);
    if (refIssue) issues.push(refIssue);
  });

  if (field.coherenceKey) {
    FIELD_DEFINITIONS.filter((candidate) =>
      coherenceKeyMatches(field, candidate),
    ).forEach((otherField) => {
      const otherOptions = selectedOptions(group, otherField.id, decisions);
      currentOptions.forEach((option) => {
        otherOptions.forEach((otherOption) => {
          const expected = option.record.relations[field.coherenceKey ?? ''];
          const actual =
            otherOption.record.relations[field.coherenceKey ?? ''];
          if (!expected || !actual || expected !== actual) {
            issues.push(
              `「${field.label}」与「${otherField.label}」引用关系不一致`,
            );
          }
        });
      });
    });
  }

  const uniqueIssues = [...new Set(issues)];
  const values = [
    ...new Set(currentOptions.map((option) => option.value)),
  ];
  const status: FieldResolution['status'] =
    uniqueIssues.length > 0
      ? 'invalid'
      : selection
        ? 'resolved'
        : 'empty';

  return {
    field,
    selections: selection ? [selection] : [],
    selectedOptions: currentOptions,
    status,
    value: field.type === 'multi' ? values.join('、') : (values[0] ?? ''),
    issues: uniqueIssues,
  };
}

function buildConflicts(
  group: RecordGroup,
  resolutions: FieldResolution[],
): FieldConflict[] {
  return FIELD_DEFINITIONS.flatMap((field) => {
    const resolution = resolutions.find(
      (candidate) => candidate.field.id === field.id,
    );
    if (resolution?.status === 'resolved') return [];

    const groups = new Map<string, SourceOption[]>();
    optionsForGroup(group, field.id).forEach((option) => {
      const key = option.value.normalize('NFKC').trim().toLocaleLowerCase();
      groups.set(key, [...(groups.get(key) ?? []), option]);
    });
    if (groups.size <= 1) return [];

    return [
      {
        fieldId: field.id,
        fieldLabel: field.label,
        values: [...groups.values()].map((options) => ({
          value: options[0].value,
          locations: [...new Set(options.map((option) => option.location))],
          options,
        })),
        reason: `${groups.size} 个来源值尚未确认选源`,
      },
    ];
  });
}

function deriveValue(
  id: string,
  resolutions: FieldResolution[],
): string {
  const valueOf = (fieldId: string) =>
    resolutions.find((item) => item.field.id === fieldId)?.status === 'resolved'
      ? resolutions.find((item) => item.field.id === fieldId)?.value
      : undefined;
  const contactName = valueOf('contactName');
  const contactEmail = valueOf('contactEmail');
  const legalName = valueOf('legalName');
  const taxId = valueOf('taxId');
  const creditLimit = Number(valueOf('creditLimit'));

  if (id === 'contactCard') {
    if (!contactName && !contactEmail) return '待确认联系人';
    return `${contactName ?? '待确认联系人'}${
      contactEmail ? ` · ${contactEmail}` : ''
    }`;
  }
  if (id === 'identityLine') {
    if (!legalName && !taxId) return '待确认企业主体';
    return `${legalName ?? '待确认名称'} / ${taxId ?? '待补充税号'}`;
  }
  if (id === 'riskBand') {
    if (!Number.isFinite(creditLimit) || creditLimit <= 0) return '待确认额度';
    if (creditLimit >= 500) return '稳健';
    if (creditLimit >= 200) return '关注';
    return '审慎';
  }
  return '';
}

export function evaluateGroup(
  group: RecordGroup,
  decisions: DecisionStore,
): GroupEvaluation {
  const resolutions = FIELD_DEFINITIONS.map((field) =>
    evaluateField(group, field, decisions),
  );
  const unresolvedConflicts = buildConflicts(group, resolutions);
  const blockers: string[] = [];

  resolutions.forEach((resolution) => {
    if (resolution.field.required && resolution.status !== 'resolved') {
      blockers.push(`必填字段「${resolution.field.label}」尚未确认`);
    }
    resolution.issues.forEach((issue) => {
      blockers.push(`「${resolution.field.label}」${issue}`);
    });
  });

  const derived = Object.fromEntries(
    DERIVED_DEFINITIONS.map((definition) => [
      definition.id,
      deriveValue(definition.id, resolutions),
    ]),
  );

  return {
    group,
    decisions: decisions[group.membership] ?? {},
    fields: resolutions,
    unresolvedConflicts,
    derived,
    blockers: [...new Set(blockers)],
    complete: blockers.length === 0,
  };
}

export function selectionForField(
  group: RecordGroup,
  fieldId: string,
  decisions: DecisionStore,
): FieldSelection | undefined {
  return decisions[group.membership]?.[fieldId];
}

export function derivedForField(fieldId: string): DerivedDefinition[] {
  return DERIVED_DEFINITIONS.filter((definition) =>
    definition.dependsOn.includes(fieldId),
  );
}

export function dependentFieldLabels(fieldId: string): string[] {
  const field = fieldById(fieldId);
  if (!field) return [];
  return FIELD_DEFINITIONS.filter(
    (candidate) =>
      candidate.id !== fieldId && coherenceKeyMatches(field, candidate),
  ).map((candidate) => candidate.label);
}

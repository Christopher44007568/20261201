import type {
  DecisionStore,
  KeyMapping,
  RecordGroup,
  SourceOption,
  StaleDecision,
} from '../types';
import { DEMO_RECORDS, recordLocation } from '../data/demo-data';
import {
  DERIVED_DEFINITIONS,
  fieldById,
  lookupReference,
} from '../data/schema';
import {
  evaluateGroup,
  optionsForRecord,
  optionsForGroup,
  referenceIssue,
  selectedOptions,
} from './merge-engine';

function optionAudit(option: SourceOption) {
  const reference = lookupReference(option.lookup, option.ref);
  return {
    optionId: option.id,
    source: option.record.source,
    recordId: option.record.id,
    sourceRow: option.record.row,
    location: option.location,
    fieldPath: option.fieldPath,
    value: option.value,
    reference: option.ref
      ? {
          id: option.ref,
          kind: option.lookup ?? 'unknown',
          resolved: reference?.detail ?? '未解析',
        }
      : null,
  };
}

function staleAudit(stale: StaleDecision) {
  const field = fieldById(stale.fieldId);
  const options = stale.optionIds
    .map((id) =>
      DEMO_RECORDS.flatMap((record) =>
        optionsForRecord(record, stale.fieldId),
      ).find((option) => option.id === id),
    )
    .filter((option): option is SourceOption => Boolean(option));

  return {
    membership: stale.membership,
    oldKeyValues: stale.keyValues,
    fieldId: stale.fieldId,
    fieldLabel: field?.label ?? stale.fieldId,
    reason: stale.reason,
    formerSelections: options.map(optionAudit),
  };
}

export function buildExport(
  mapping: KeyMapping,
  groups: RecordGroup[],
  decisions: DecisionStore,
  staleDecisions: StaleDecision[],
  generatedAt = new Date().toISOString(),
) {
  const evaluated = groups.map((group) => evaluateGroup(group, decisions));
  const groupExports = evaluated.map((evaluation) => {
    const { group } = evaluation;
    const fields = evaluation.fields.map((resolution) => {
      const options = optionsForGroup(group, resolution.field.id);
      const current = selectedOptions(
        group,
        resolution.field.id,
        decisions,
      );
      return {
        fieldId: resolution.field.id,
        fieldLabel: resolution.field.label,
        type: resolution.field.type,
        status: resolution.status,
        mergedValue: resolution.value,
        issues: resolution.issues,
        selectedLocations: current.map(optionAudit),
        sourceLocations: options.map((option) => ({
          ...optionAudit(option),
          referenceIssue: referenceIssue(group, option),
        })),
      };
    });

    const references = evaluation.fields.flatMap((resolution) =>
      resolution.selectedOptions
        .filter((option) => Boolean(option.ref))
        .map((option) => {
          const entry = lookupReference(option.lookup, option.ref);
          return {
            fieldId: option.fieldId,
            fieldLabel: resolution.field.label,
            ref: option.ref,
            kind: option.lookup ?? 'unknown',
            resolvedLabel: entry?.label ?? null,
            detail: entry?.detail ?? null,
            region: entry?.region ?? null,
            issue: referenceIssue(group, option),
          };
        }),
    );

    const unresolvedConflicts = evaluation.unresolvedConflicts.map(
      (conflict) => ({
        fieldId: conflict.fieldId,
        fieldLabel: conflict.fieldLabel,
        reason: conflict.reason,
        values: conflict.values.map((value) => ({
          value: value.value,
          locations: value.locations,
          sourceLocations: value.options.map(optionAudit),
        })),
      }),
    );

    return {
      keyValues: group.keyValues,
      membershipId: group.membership,
      businessKeyLabel: group.keyValues.join(' / '),
      complete: evaluation.complete,
      blockers: evaluation.blockers,
      sourceRecords: group.allRecords.map((record) => ({
        recordId: record.id,
        source: record.source,
        sourceRow: record.row,
        location: recordLocation(record),
        businessKey: record.keys,
      })),
      fields,
      derivedFields: DERIVED_DEFINITIONS.map((definition) => ({
        fieldId: definition.id,
        fieldLabel: definition.label,
        value: evaluation.derived[definition.id],
        dependsOn: definition.dependsOn,
        formula: definition.formula,
      })),
      references,
      unresolvedConflicts,
    };
  });

  return {
    schemaVersion: 'merge-review/v1',
    generatedAt,
    storage: 'browser-local-only',
    mapping,
    summary: {
      groupCount: groups.length,
      baselineRows: groups.reduce(
        (total, group) => total + group.baseline.length,
        0,
      ),
      sourceARows: groups.reduce((total, group) => total + group.a.length, 0),
      sourceBRows: groups.reduce((total, group) => total + group.b.length, 0),
      confirmedFields: groupExports.reduce(
        (total, group) =>
          total +
          group.fields.filter((field) => field.status === 'resolved').length,
        0,
      ),
      unresolvedConflictCount: groupExports.reduce(
        (total, group) => total + group.unresolvedConflicts.length,
        0,
      ),
      invalidatedDecisions: staleDecisions.length,
    },
    groups: groupExports,
    invalidatedDecisions: staleDecisions.map(staleAudit),
  };
}

export function downloadExport(
  payload: ReturnType<typeof buildExport>,
  fileName = `merge-review-${new Date().toISOString().slice(0, 10)}.json`,
): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

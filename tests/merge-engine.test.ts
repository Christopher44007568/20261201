import { describe, expect, it } from 'vitest';
import { DEMO_RECORDS } from '../src/data/demo-data';
import { DEFAULT_MAPPING } from '../src/data/schema';
import { groupByMapping, regroupWithDecisions } from '../src/core/grouping';
import {
  applyOptionSelection,
  clearFieldSelection,
  evaluateGroup,
  optionAvailability,
  optionsForGroup,
} from '../src/core/merge-engine';
import { buildExport } from '../src/core/exporter';
import type { DecisionStore, KeyMapping } from '../src/types';

const PORTAL_MAPPING: KeyMapping = {
  parts: [
    {
      id: 'customer',
      label: '门户编码',
      baselineField: 'portalCode',
      aField: 'portalId',
      bField: 'portalId',
    },
    {
      id: 'region',
      label: '区域',
      baselineField: 'region',
      aField: 'area',
      bField: 'zone',
    },
  ],
};

function select(groupIndex: number, fieldId: string, index = 0) {
  const groups = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING);
  const group = groups[groupIndex];
  const option = optionsForGroup(group, fieldId)[index];
  const result = applyOptionSelection(group, fieldId, option.id, {});
  expect(result.accepted).toBe(true);
  return result.decisions;
}

describe('business-key grouping', () => {
  it('groups ten customers with the default composite key', () => {
    const groups = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING);
    expect(groups).toHaveLength(10);
    expect(groups.every((group) => group.baseline.length === 1)).toBe(true);
    expect(groups.reduce((sum, group) => sum + group.a.length, 0)).toBe(15);
    expect(groups.reduce((sum, group) => sum + group.b.length, 0)).toBe(14);
  });

  it('keeps one-to-many and many-to-many child rows in their aligned group', () => {
    const groups = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING);
    const manyToMany = groups.find((group) => group.keyValues[0] === 'C-1001');
    const oneToMany = groups.find((group) => group.keyValues[0] === 'C-1002');
    expect(manyToMany?.a).toHaveLength(2);
    expect(manyToMany?.b).toHaveLength(2);
    expect(oneToMany?.a).toHaveLength(2);
    expect(oneToMany?.b).toHaveLength(1);
  });

  it('also supports a single business key', () => {
    const singleKey: KeyMapping = {
      parts: [DEFAULT_MAPPING.parts[0]],
    };
    const groups = groupByMapping(DEMO_RECORDS, singleKey);
    expect(groups).toHaveLength(10);
    expect(groups.every((group) => group.keyValues.length === 1)).toBe(true);
  });

  it('regroups the same ten rows into four portal groups', () => {
    const groups = groupByMapping(DEMO_RECORDS, PORTAL_MAPPING);
    expect(groups).toHaveLength(4);
    const east = groups.find((group) => group.keyValues[0] === 'PORT-E');
    expect(east?.baseline.length).toBe(3);
    expect(east?.a.length).toBe(6);
    expect(east?.b.length).toBe(4);
  });
});

describe('decision dependency tracking', () => {
  it('invalidates key-dependent choices but migrates unrelated choices', () => {
    const originalGroups = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING);
    const first = originalGroups[0];
    let decisions: DecisionStore = {};

    for (const fieldId of ['industry', 'billingAddress']) {
      const option = optionsForGroup(first, fieldId)[0];
      const result = applyOptionSelection(
        first,
        fieldId,
        option.id,
        decisions,
      );
      expect(result.accepted).toBe(true);
      decisions = result.decisions;
    }

    const regrouped = regroupWithDecisions(
      DEMO_RECORDS,
      PORTAL_MAPPING,
      originalGroups,
      decisions,
      [],
      DEFAULT_MAPPING,
    );

    expect(regrouped.groups).toHaveLength(4);
    expect(regrouped.preserved).toBe(1);
    expect(regrouped.invalidated).toBe(1);
    expect(regrouped.staleDecisions[0].fieldId).toBe('billingAddress');
    expect(regrouped.staleDecisions[0].reason).toContain('主键');
    expect(
      Object.values(regrouped.decisions).some(
        (group) => group.industry?.optionIds.length === 1,
      ),
    ).toBe(true);
  });

  it('clears only the cancelled field and retains all other confirmations', () => {
    const group = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING)[0];
    let decisions: DecisionStore = {};

    for (const fieldId of ['industry', 'contactName', 'serviceTags']) {
      const option = optionsForGroup(group, fieldId)[0];
      decisions = applyOptionSelection(
        group,
        fieldId,
        option.id,
        decisions,
      ).decisions;
    }

    const result = clearFieldSelection(group, 'industry', decisions);
    expect(result.accepted).toBe(true);
    expect(result.decisions[group.membership].industry).toBeUndefined();
    expect(result.decisions[group.membership].contactName).toEqual(
      decisions[group.membership].contactName,
    );
    expect(result.decisions[group.membership].serviceTags).toEqual(
      decisions[group.membership].serviceTags,
    );
  });

  it('blocks a second contact part from a different contact reference', () => {
    const group = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING)[0];
    const nameOption = optionsForGroup(group, 'contactName').find(
      (option) => option.record.relations.contactRef === 'CT-1001A',
    );
    const emailOptions = optionsForGroup(group, 'contactEmail');
    const conflictOption = emailOptions.find(
      (option) => option.record.relations.contactRef === 'CT-1001B',
    );
    expect(nameOption).toBeDefined();
    expect(conflictOption).toBeDefined();

    const decisions = applyOptionSelection(
      group,
      'contactName',
      nameOption!.id,
      {},
    ).decisions;
    const availability = optionAvailability(
      group,
      {
        id: 'contactEmail',
        label: '联系邮箱',
        type: 'text',
        conflictGroup: 'contact',
        coherenceKey: 'contactRef',
        description: '',
      },
      conflictOption!,
      decisions,
    );
    expect(availability.allowed).toBe(false);
    expect(availability.reasons.join('')).toContain('引用关系冲突');
  });
});

describe('validation and audit export', () => {
  it('prevents a complete merge while required fields are missing', () => {
    const group = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING)[0];
    const evaluation = evaluateGroup(group, {});
    expect(evaluation.complete).toBe(false);
    expect(evaluation.blockers.join('')).toContain('必填字段');
    expect(evaluation.unresolvedConflicts.length).toBeGreaterThan(0);
  });

  it('exports all candidate source locations and unresolved conflicts', () => {
    const groups = groupByMapping(DEMO_RECORDS, DEFAULT_MAPPING);
    const decisions = select(0, 'industry');
    const payload = buildExport(
      DEFAULT_MAPPING,
      groups,
      decisions,
      [],
      '2026-12-01T00:00:00.000Z',
    );
    const first = payload.groups[0];
    const emailField = first.fields.find(
      (field) => field.fieldId === 'contactEmail',
    );
    const expectedEmailLocations = optionsForGroup(
      groups[0],
      'contactEmail',
    ).length;

    expect(emailField?.sourceLocations).toHaveLength(
      expectedEmailLocations,
    );
    expect(first.unresolvedConflicts.length).toBeGreaterThan(0);
    expect(
      first.unresolvedConflicts.every((conflict) =>
        conflict.values.every((value) => value.locations.length > 0),
      ),
    ).toBe(true);
    expect(first.sourceRecords.every((record) => record.location)).toBe(true);
    expect(payload.summary.groupCount).toBe(10);
    expect(payload.storage).toBe('browser-local-only');
  });
});

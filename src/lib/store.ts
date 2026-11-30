import { writable } from 'svelte/store';
import type {
  MergeUnit,
  ProjectState,
  ThreeWayRow,
  VersionId,
  VersionInput
} from './types';
import { VERSION_IDS } from './types';
import { splitParagraphs } from './text';
import { alignThreeWays } from './threeWay';
import {
  buildUnits,
  combineUnits,
  moveUnit,
  reorderDefaults,
  splitUnit,
  updateUnitNote,
  updateUnitText
} from './merge';
import { loadProject, saveProject } from './storage';
import { SAMPLE_VERSIONS } from './sample';

export interface DerivedAlignment {
  rows: ThreeWayRow[];
  rowsById: Map<string, ThreeWayRow>;
  counts: Record<VersionId, number>;
}

interface StoreState {
  versions: VersionInput[];
  order: VersionId[];
  units: MergeUnit[];
  editedUnitIds: string[];
  alignment: DerivedAlignment;
  dirty: boolean;
}

function computeAlignment(versions: VersionInput[]): DerivedAlignment {
  const byId = new Map(versions.map((version) => [version.id, version]));
  const paragraphs = VERSION_IDS.map((id) => splitParagraphs(byId.get(id)?.text ?? ''));
  const { rows } = alignThreeWays(paragraphs[0], paragraphs[1], paragraphs[2]);
  const counts = {
    v1: paragraphs[0].length,
    v2: paragraphs[1].length,
    v3: paragraphs[2].length
  } as Record<VersionId, number>;
  return { rows, rowsById: new Map(rows.map((row) => [row.id, row])), counts };
}

function makeInitialState(): StoreState {
  const restored = loadProject();
  const versions: VersionInput[] =
    restored?.versions && restored.versions.length === 3
      ? restored.versions
      : SAMPLE_VERSIONS.map((version) => ({ ...version }));
  const order: VersionId[] =
    restored?.order && restored.order.length === 3 ? restored.order : [...VERSION_IDS];
  const alignment = computeAlignment(versions);
  const units: MergeUnit[] =
    restored?.units && restored.units.length > 0
      ? restored.units
      : buildUnits(alignment.rows, order);
  return {
    versions,
    order,
    units,
    editedUnitIds: [],
    alignment,
    dirty: Boolean(restored)
  };
}

function persist(state: StoreState): void {
  const project: ProjectState = {
    versions: state.versions,
    order: state.order,
    units: state.units
  };
  saveProject(project);
}

function rebuildUnits(state: StoreState, keepUnits: boolean): StoreState {
  const alignment = computeAlignment(state.versions);
  if (!keepUnits) {
    return { ...state, alignment, units: buildUnits(alignment.rows, state.order), editedUnitIds: [] };
  }
  const knownRows = new Set(alignment.rows.map((row) => row.id));
  const units = state.units.filter((unit) => unit.rowIds.some((rowId) => knownRows.has(rowId)));
  return { ...state, alignment, units };
}

function createStore() {
  const initial = makeInitialState();
  const { subscribe, update } = writable<StoreState>(initial);

  const mutate = (producer: (state: StoreState) => StoreState, persistAfter = true) =>
    update((state) => {
      const next = producer(state);
      if (persistAfter) persist(next);
      return next;
    });

  return {
    subscribe,
    updateVersionText(id: VersionId, text: string) {
      mutate((state) => {
        const versions = state.versions.map((version) =>
          version.id === id ? { ...version, text } : version
        );
        return rebuildUnits({ ...state, versions, dirty: true }, false);
      });
    },
    updateVersionLabel(id: VersionId, label: string) {
      mutate((state) => ({
        ...state,
        dirty: true,
        versions: state.versions.map((version) =>
          version.id === id ? { ...version, label } : version
        )
      }));
    },
    setOrder(order: VersionId[]) {
      mutate((state) => ({
        ...state,
        order,
        units: reorderDefaults(
          state.units,
          state.alignment.rowsById,
          order,
          new Set(state.editedUnitIds)
        )
      }));
    },
    setUnitText(unitId: string, text: string) {
      mutate((state) => ({
        ...state,
        dirty: true,
        editedUnitIds: state.editedUnitIds.includes(unitId)
          ? state.editedUnitIds
          : [...state.editedUnitIds, unitId],
        units: updateUnitText(state.units, unitId, text)
      }));
    },
    setUnitNote(unitId: string, note: string) {
      mutate((state) => ({ ...state, dirty: true, units: updateUnitNote(state.units, unitId, note) }));
    },
    combine(ids: string[]) {
      mutate((state) => ({ ...state, units: combineUnits(state.units, ids) }));
    },
    split(unitId: string) {
      mutate((state) => ({ ...state, units: splitUnit(state.units, unitId) }));
    },
    move(unitId: string, delta: -1 | 1) {
      mutate((state) => ({ ...state, units: moveUnit(state.units, unitId, delta) }));
    },
    loadSample() {
      mutate((state) =>
        rebuildUnits(
          {
            ...state,
            versions: SAMPLE_VERSIONS.map((version) => ({ ...version })),
            order: [...VERSION_IDS],
            editedUnitIds: [],
            dirty: true
          },
          false
        )
      );
    },
    clearAll() {
      mutate((state) =>
        rebuildUnits(
          {
            ...state,
            versions: state.versions.map((version) => ({ ...version, text: '' })),
            editedUnitIds: [],
            dirty: true
          },
          false
        )
      );
    }
  };
}

export const mergerStore = createStore();

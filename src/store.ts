import { computed, ref, shallowRef } from 'vue';
import { Orchestrator } from './engine/orchestrator';
import type { EngineInput, SavedConfig, TransformOp } from './engine/types';
import { sampleInput } from './data/sample';

const STORAGE_KEY = 'schema-mapping-orchestrator:v1';

const input = ref<EngineInput>(structuredClone(sampleInput));
const orch = shallowRef(new Orchestrator(structuredClone(sampleInput)));
const tick = ref(0);
const lastAffected = ref<string[]>([]);

function refresh() {
  tick.value++;
}

export function useStore() {
  const mappings = computed(() => {
    void tick.value;
    return orch.value.targets.map((t) => ({
      target: t,
      mapping: orch.value.mappings.get(t.id)!,
    }));
  });
  const conflicts = computed(() => {
    void tick.value;
    return orch.value.conflicts;
  });
  const coverage = computed(() => {
    void tick.value;
    return orch.value.coverage();
  });
  const headers = computed(() => {
    void tick.value;
    return orch.value.headers;
  });

  function loadInput(next: EngineInput) {
    input.value = structuredClone(next);
    orch.value = new Orchestrator(structuredClone(next));
    lastAffected.value = [];
    refresh();
  }

  function editHeader(id: string, path: string[], sample?: string) {
    lastAffected.value = orch.value.updateHeader(id, path, sample);
    refresh();
  }

  function decide(targetId: string, sources: string[]) {
    orch.value.decide(targetId, sources);
    refresh();
  }

  function setTransforms(targetId: string, transforms: TransformOp[]) {
    orch.value.setTransforms(targetId, transforms);
    refresh();
  }

  function resolveConflict(id: string) {
    orch.value.resolveConflict(id);
    refresh();
  }

  function save(): string {
    const payload = JSON.stringify({ input: input.value, config: orch.value.serialize() }, null, 2);
    localStorage.setItem(STORAGE_KEY, payload);
    return payload;
  }

  function restore(payload?: string): boolean {
    const raw = payload ?? localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw) as { input: EngineInput; config: SavedConfig };
      input.value = parsed.input;
      orch.value = Orchestrator.restore(structuredClone(parsed.input), parsed.config);
      lastAffected.value = [];
      refresh();
      return true;
    } catch {
      return false;
    }
  }

  function hasSaved() {
    return localStorage.getItem(STORAGE_KEY) !== null;
  }

  return {
    orch,
    mappings,
    conflicts,
    coverage,
    headers,
    lastAffected,
    loadInput,
    editHeader,
    decide,
    setTransforms,
    resolveConflict,
    save,
    restore,
    hasSaved,
  };
}

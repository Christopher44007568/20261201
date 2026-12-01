import { getContext, setContext } from 'svelte';
import { WorkspaceStore } from '../core/store';
import { loadState, StatePersister } from '../core/persistence';
import { createSampleDocument } from '../core/sampleDocument';
import type { WorkspaceState } from '../core/types';

const CONTEXT_KEY = Symbol('workspace');

export interface AcceptanceReport {
  startedAt: number;
  finishedAt: number;
  rounds: number;
  failures: string[];
  reloadVerified: boolean;
}

/**
 * Svelte 5 响应式外壳：业务逻辑全部在 WorkspaceStore，
 * 这里只负责把不可变快照接入 runes 并调度 IndexedDB 持久化。
 */
export class Workspace {
  store = new WorkspaceStore();
  state = $state<WorkspaceState>(this.store.getState());
  ready = $state(false);
  persister = new StatePersister(300);
  acceptance = $state<AcceptanceReport | null>(null);

  constructor() {
    this.store.subscribe((state) => {
      this.state = state;
      this.persister.schedule(state);
    });
  }

  async init(): Promise<void> {
    const saved = await loadState();
    if (saved && saved.paragraphs.length > 0) {
      this.store.hydrate(saved);
    } else {
      const sample = createSampleDocument();
      this.store.loadDocument(sample.title, sample.paragraphs, sample.issues);
      await this.persister.flush();
    }
    this.ready = true;
  }

  async regenerateSample(): Promise<void> {
    const sample = createSampleDocument();
    this.store.loadDocument(sample.title, sample.paragraphs, sample.issues);
    await this.persister.flush();
  }

  async flush(): Promise<void> {
    await this.persister.flush();
  }
}

export function initWorkspace(): Workspace {
  const workspace = new Workspace();
  setContext(CONTEXT_KEY, workspace);
  return workspace;
}

export function getWorkspace(): Workspace {
  return getContext<Workspace>(CONTEXT_KEY);
}

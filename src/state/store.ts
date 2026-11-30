import type {
  BusinessRecord,
  ChangeEvent,
  DivisionRecord,
  ManualDecision,
  MappingResult,
  TransitionEdge,
} from '../core/types';
import { buildEdges, deriveEvents } from '../core/event-deriver';
import { mapBusinessRecords } from '../core/mapping';

const STORAGE_KEY = 'admin-normalizer-decisions-v1';

export interface Dataset {
  history: DivisionRecord[];
  current: DivisionRecord[];
  explicitEvents: ChangeEvent[];
  business: BusinessRecord[];
  businessHeaders: string[];
  edges: TransitionEdge[];
  results: MappingResult[];
  decisions: Map<string, ManualDecision>;
  /** 已导入文件名，用于界面展示 */
  loadedFiles: Record<string, string>;
}

type Listener = (dataset: Dataset) => void;

class NormalizerStore {
  private dataset: Dataset = {
    history: [],
    current: [],
    explicitEvents: [],
    business: [],
    businessHeaders: [],
    edges: [],
    results: [],
    decisions: loadDecisions(),
    loadedFiles: {},
  };

  private listeners = new Set<Listener>();

  getState(): Dataset {
    return this.dataset;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.recompute();
    this.listeners.forEach((listener) => listener(this.dataset));
  }

  setHistory(records: DivisionRecord[], fileName: string): void {
    this.dataset = {
      ...this.dataset,
      history: records,
      loadedFiles: { ...this.dataset.loadedFiles, history: fileName },
    };
    this.emit();
  }

  setCurrent(records: DivisionRecord[], fileName: string): void {
    this.dataset = {
      ...this.dataset,
      current: records,
      loadedFiles: { ...this.dataset.loadedFiles, current: fileName },
    };
    this.emit();
  }

  setEvents(events: ChangeEvent[], fileName: string): void {
    this.dataset = {
      ...this.dataset,
      explicitEvents: events,
      loadedFiles: { ...this.dataset.loadedFiles, events: fileName },
    };
    this.emit();
  }

  setBusiness(
    records: BusinessRecord[],
    headers: string[],
    fileName: string,
  ): void {
    this.dataset = {
      ...this.dataset,
      business: records,
      businessHeaders: headers,
      loadedFiles: { ...this.dataset.loadedFiles, business: fileName },
    };
    this.emit();
  }

  /** 人工决定；applyToAll 时按原代码对所有同类记录生效 */
  decide(originalCode: string, decision: Omit<ManualDecision, 'originalCode'>): void {
    const decisions = new Map(this.dataset.decisions);
    decisions.set(originalCode, { ...decision, originalCode });
    persistDecisions(decisions);
    this.dataset = { ...this.dataset, decisions };
    this.emit();
  }

  clearDecision(originalCode: string): void {
    const decisions = new Map(this.dataset.decisions);
    decisions.delete(originalCode);
    persistDecisions(decisions);
    this.dataset = { ...this.dataset, decisions };
    this.emit();
  }

  resetAll(): void {
    const decisions = new Map<string, ManualDecision>();
    persistDecisions(decisions);
    this.dataset = {
      ...this.dataset,
      history: [],
      current: [],
      explicitEvents: [],
      business: [],
      businessHeaders: [],
      edges: [],
      results: [],
      decisions,
      loadedFiles: {},
    };
    this.emit();
  }

  private recompute(): void {
    const autoEvents = deriveEvents(this.dataset.history, this.dataset.current);
    const events = [...autoEvents, ...this.dataset.explicitEvents];
    const edges = buildEdges(events);
    const results = this.dataset.business.length
      ? mapBusinessRecords(this.dataset.business, {
          current: this.dataset.current,
          edges,
          decisions: this.dataset.decisions,
        })
      : [];
    this.dataset = { ...this.dataset, edges, results };
  }
}

function loadDecisions(): Map<string, ManualDecision> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as ManualDecision[];
    return new Map(parsed.map((item) => [item.originalCode, item]));
  } catch {
    return new Map();
  }
}

function persistDecisions(decisions: Map<string, ManualDecision>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...decisions.values()]));
  } catch {
    // 隐私模式或存储被禁用时，人工决定仍在当前会话内存中生效
  }
}

export const store = new NormalizerStore();

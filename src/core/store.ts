import type { EngineConfig, LocalTable, MaskedTableResult, PolicyKind } from './types.js';
import { isReversible } from './types.js';
import { TokenVault } from './vault.js';

export interface AppState {
  tables: LocalTable[];
  config: EngineConfig;
  /** 最近一次成功批量应用的结果（仅全部成功后才有值） */
  lastRun: MaskedTableResult[] | null;
  lastRunStats: { collisions: number; missing: number; newTokens: number } | null;
}

type Listener = () => void;

const CONFIG_KEY = 'pseudonym-workbench.config.v1';

export class AppStore {
  state: AppState = {
    tables: [],
    config: {
      salt: 'workbench-default-salt',
      policies: { name: 'fpe', id: 'fpe', address: 'fpe' },
    },
    lastRun: null,
    lastRunStats: null,
  };

  vault = new TokenVault();
  private listeners = new Set<Listener>();

  constructor() {
    this.vault.load();
    try {
      const raw = globalThis.localStorage?.getItem(CONFIG_KEY);
      if (raw) {
        const cfg = JSON.parse(raw) as EngineConfig;
        if (cfg && typeof cfg.salt === 'string' && cfg.policies) {
          this.state.config = cfg;
        }
      }
    } catch {
      /* 忽略 */
    }
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private persistConfig(): void {
    try {
      globalThis.localStorage?.setItem(CONFIG_KEY, JSON.stringify(this.state.config));
    } catch {
      /* 忽略 */
    }
  }

  setTables(tables: LocalTable[]): void {
    this.state.tables = tables;
    this.state.lastRun = null;
    this.state.lastRunStats = null;
    this.emit();
  }

  addTable(table: LocalTable): void {
    this.setTables([...this.state.tables, table]);
  }

  removeTable(id: string): void {
    this.setTables(this.state.tables.filter((t) => t.id !== id));
  }

  updateTable(table: LocalTable): void {
    this.setTables(this.state.tables.map((t) => (t.id === table.id ? table : t)));
  }

  setSalt(salt: string): void {
    this.state.config = { ...this.state.config, salt };
    this.state.lastRun = null;
    this.persistConfig();
    this.emit();
  }

  setPolicy(role: 'name' | 'id' | 'address', policy: PolicyKind): void {
    this.state.config = {
      ...this.state.config,
      policies: { ...this.state.config.policies, [role]: policy },
    };
    this.state.lastRun = null;
    this.persistConfig();
    this.emit();
  }

  /** 策略切换是否需要重新确认（可逆 <-> 不可逆） */
  static needsConfirm(from: PolicyKind, to: PolicyKind): boolean {
    return from !== to && isReversible(from) !== isReversible(to);
  }

  setLastRun(results: MaskedTableResult[], stats: AppState['lastRunStats']): void {
    this.state.lastRun = results;
    this.state.lastRunStats = stats;
    this.emit();
  }
}

export const store = new AppStore();

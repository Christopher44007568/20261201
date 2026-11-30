import type { MaskableRole, VaultData, VaultEntry } from './types.js';

const STORAGE_KEY = 'pseudonym-workbench.vault.v1';

const SEP = '';

/**
 * 可逆令牌库：original -> token，按角色分桶。
 * 支持事务式暂存（begin/commit/rollback），保证批量应用的原子性。
 */
export class TokenVault {
  private committed = new Map<string, string>();
  private staged: Map<string, string> | null = null;
  private counters = new Map<MaskableRole, number>();

  private static key(role: MaskableRole, original: string): string {
    return role + SEP + original;
  }

  private get active(): Map<string, string> {
    return this.staged ?? this.committed;
  }

  lookup(role: MaskableRole, original: string): string | undefined {
    return this.active.get(TokenVault.key(role, original));
  }

  /** 分配下一个令牌号（同一事务内递增，提交后才持久） */
  nextToken(role: MaskableRole, original: string): string {
    const existing = this.lookup(role, original);
    if (existing) return existing;
    const prefix = { name: 'N', id: 'I', address: 'A', entityKey: 'I' }[role];
    const next = (this.counters.get(role) ?? this.highestCommitted(role, prefix)) + 1;
    this.counters.set(role, next);
    const token = `${prefix}-${String(next).padStart(4, '0')}`;
    this.active.set(TokenVault.key(role, original), token);
    return token;
  }

  private highestCommitted(role: MaskableRole, prefix: string): number {
    let max = 0;
    for (const [key, token] of this.committed) {
      if (!key.startsWith(role + SEP)) continue;
      const m = /-(\d+)$/.exec(token);
      if (m && token.startsWith(prefix + '-')) max = Math.max(max, parseInt(m[1], 10));
    }
    return max;
  }

  begin(): void {
    if (this.staged) throw new Error('vault transaction already open');
    this.staged = new Map(this.committed);
  }

  /** 提交暂存内容并持久化；返回新增条目 */
  commit(): VaultEntry[] {
    if (!this.staged) return [];
    const added: VaultEntry[] = [];
    for (const [key, token] of this.staged) {
      if (!this.committed.has(key)) {
        const sep = key.indexOf(SEP);
        added.push({
          role: key.slice(0, sep) as MaskableRole,
          original: key.slice(sep + 1),
          token,
        });
      }
    }
    this.committed = this.staged;
    this.staged = null;
    this.persist();
    return added;
  }

  rollback(): void {
    this.staged = null;
    this.counters.clear();
  }

  entries(): VaultEntry[] {
    return TokenVault.toEntries(this.committed);
  }

  /** 事务暂存区的条目（预览用，不提交） */
  stagedEntries(): VaultEntry[] {
    return TokenVault.toEntries(this.active);
  }

  private static toEntries(map: Map<string, string>): VaultEntry[] {
    const out: VaultEntry[] = [];
    for (const [key, token] of map) {
      const sep = key.indexOf(SEP);
      out.push({
        role: key.slice(0, sep) as MaskableRole,
        original: key.slice(sep + 1),
        token,
      });
    }
    return out.sort((a, b) => a.token.localeCompare(b.token));
  }

  clearRole(role: MaskableRole): void {
    for (const key of [...this.committed.keys()]) {
      if (key.startsWith(role + SEP)) this.committed.delete(key);
    }
    this.counters.delete(role);
    this.persist();
  }

  clearAll(): void {
    this.committed.clear();
    this.counters.clear();
    this.persist();
  }

  exportJson(): string {
    const data: VaultData = { version: 1, entries: this.entries() };
    return JSON.stringify(data, null, 2);
  }

  importJson(json: string): number {
    const data = JSON.parse(json) as VaultData;
    if (data.version !== 1 || !Array.isArray(data.entries)) {
      throw new Error('令牌库文件格式不正确');
    }
    for (const e of data.entries) {
      this.committed.set(TokenVault.key(e.role, e.original), e.token);
    }
    this.counters.clear();
    this.persist();
    return data.entries.length;
  }

  load(): void {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as VaultData;
      for (const e of data.entries ?? []) {
        this.committed.set(TokenVault.key(e.role, e.original), e.token);
      }
    } catch {
      /* 本地存储不可用时忽略 */
    }
  }

  private persist(): void {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, this.exportJson());
    } catch {
      /* 忽略持久化失败（如隐私模式） */
    }
  }
}

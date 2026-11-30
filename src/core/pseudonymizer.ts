import { sha256Hex, hashToInt } from './sha256.js';
import type {
  EngineConfig,
  LocalTable,
  MaskableRole,
  MaskedTableResult,
  VaultEntry,
} from './types.js';
import { TokenVault } from './vault.js';

const SURNAMES = ['王', '李', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴', '徐', '孙', '胡', '朱', '高', '林'];
const GIVEN = ['伟', '芳', '娜', '敏', '静', '磊', '军', '洋', '勇', '艳', '杰', '涛', '明', '超', '秀兰', '霞'];
const CITIES = ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '西安', '南京', '重庆'];
const ROADS = ['中山路', '解放大道', '人民路', '建设街', '和平大道', '文化路', '朝阳街', '滨江路'];

export function isMissing(value: string | null | undefined): boolean {
  return value == null || value.trim() === '';
}

/** 碰撞登记表：alias -> 拥有者（实体组键或原值） */
class CollisionRegistry {
  private owners = new Map<string, Map<string, string>>();

  /** 查询别名是否被其他拥有者占用 */
  takenByOther(role: MaskableRole, alias: string, owner: string): boolean {
    const table = this.owners.get(role);
    if (!table || !table.has(alias)) return false;
    return table.get(alias) !== owner;
  }

  /** 返回无碰撞别名；若基础别名被其他拥有者占用则追加序号 */
  claim(role: MaskableRole, base: string, owner: string): { alias: string; collided: boolean } {
    let table = this.owners.get(role);
    if (!table) {
      table = new Map();
      this.owners.set(role, table);
    }
    let alias = base;
    let n = 1;
    let collided = false;
    while (table.has(alias) && table.get(alias) !== owner) {
      collided = true;
      n += 1;
      alias = `${base}#${n}`;
    }
    table.set(alias, owner);
    return { alias, collided };
  }
}

/** 格式保留的编号替换：字母->字母、数字->数字，其余字符原样保留 */
function formatPreserveId(value: string, digest: string): string {
  let ptr = 0;
  const next = () => {
    const v = hashToInt(digest, ptr % (digest.length - 1), 2);
    ptr += 2;
    return v;
  };
  let out = '';
  for (const ch of value) {
    if (ch >= '0' && ch <= '9') out += String(next() % 10);
    else if (ch >= 'A' && ch <= 'Z') out += String.fromCharCode(65 + (next() % 26));
    else if (ch >= 'a' && ch <= 'z') out += String.fromCharCode(97 + (next() % 26));
    else out += ch;
  }
  return out;
}

function syntheticName(digest: string): string {
  const s = SURNAMES[hashToInt(digest, 0, 4) % SURNAMES.length];
  const g = GIVEN[hashToInt(digest, 4, 4) % GIVEN.length];
  return s + g;
}

function syntheticAddress(digest: string): string {
  const city = CITIES[hashToInt(digest, 0, 4) % CITIES.length];
  const road = ROADS[hashToInt(digest, 4, 4) % ROADS.length];
  const no = (hashToInt(digest, 8, 4) % 900) + 100;
  return `${city}市${road}${no}号`;
}

export interface EngineRun {
  results: MaskedTableResult[];
  newTokens: VaultEntry[];
  collisionsResolved: number;
  skippedMissing: number;
}

/**
 * 假名化引擎。
 * 一致性规则：
 *  - 若行内存在实体键（entityKey 列），则该行的姓名/地址/编号别名由
 *    H(salt, entityKey, role) 派生 —— 同一实体跨表得到一致别名（分组一致映射）。
 *  - 无实体键时退化为 H(salt, role, 原值)，保证相同原值映射一致。
 */
export class Pseudonymizer {
  constructor(
    private config: EngineConfig,
    private vault: TokenVault,
  ) {}

  private digestFor(role: MaskableRole, value: string, entityKey: string | null, attempt: number): string {
    const seed = entityKey != null
      ? `${this.config.salt}|entity|${entityKey}|${role}|${attempt}`
      : `${this.config.salt}|value|${role}|${value}|${attempt}`;
    return sha256Hex(seed);
  }

  private maskOne(
    role: MaskableRole,
    value: string,
    entityKey: string | null,
    registry: CollisionRegistry,
    stats: { collisions: number },
  ): string {
    const policy = role === 'entityKey' ? this.config.policies.id : this.config.policies[role];
    const owner = entityKey != null ? `entity:${entityKey}` : `value:${role}:${value}`;

    if (policy === 'token') {
      // 可逆令牌：以实体键为库键保证跨表一致；无实体键时以原值为键
      const vaultKey = entityKey != null ? `entity:${entityKey}` : value;
      const token = this.vault.nextToken(role, vaultKey);
      const { alias, collided } = registry.claim(role, token, owner);
      if (collided) stats.collisions += 1;
      return alias;
    }

    if (policy === 'hash') {
      const digest = this.digestFor(role, value, entityKey, 0);
      const { alias, collided } = registry.claim(role, 'H:' + digest.slice(0, 12), owner);
      if (collided) stats.collisions += 1;
      return alias;
    }

    // fpe：格式保留替换；碰撞时用 attempt 重新派生
    let lastBase = '';
    for (let attempt = 0; attempt < 1000; attempt++) {
      const digest = this.digestFor(role, value, entityKey, attempt);
      const base =
        role === 'name'
          ? syntheticName(digest)
          : role === 'address'
            ? syntheticAddress(digest)
            : formatPreserveId(value, digest);
      lastBase = base;
      if (registry.takenByOther(role, base, owner)) {
        stats.collisions += 1;
        continue;
      }
      const { alias, collided } = registry.claim(role, base, owner);
      if (collided) stats.collisions += 1;
      return alias;
    }
    // 别名空间耗尽（如有限的合成姓名空间）：退化为序号后缀，保证无碰撞
    const fallback = registry.claim(role, lastBase, owner);
    if (fallback.collided) stats.collisions += 1;
    return fallback.alias;
  }

  maskTable(table: LocalTable, registry: CollisionRegistry): MaskedTableResult {
    const keyIdx = table.columns.findIndex((c) => c.role === 'entityKey');
    const stats = { collisions: 0 };
    let skippedMissing = 0;
    const rows = table.rows.map((row, rowIndex) => {
      const entityKey = keyIdx >= 0 && !isMissing(row[keyIdx]) ? row[keyIdx].trim() : null;
      return row.map((cell, colIdx) => {
        const role = table.columns[colIdx]?.role ?? 'none';
        if (role === 'none') return cell;
        if (isMissing(cell)) {
          skippedMissing += 1;
          return cell; // 缺值原样保留
        }
        try {
          return this.maskOne(role as MaskableRole, cell.trim(), entityKey, registry, stats);
        } catch (err) {
          throw new Error(
            `表「${table.name}」第 ${rowIndex + 1} 行第 ${colIdx + 1} 列脱敏失败: ${(err as Error).message}`,
          );
        }
      });
    });
    return {
      tableId: table.id,
      tableName: table.name,
      columns: table.columns.map((c) => c.name),
      rows,
      newTokens: [],
      skippedMissing,
      collisionsResolved: stats.collisions,
    };
  }

  /**
   * 事务式批量处理：全部成功才提交令牌库；任一失败即回滚。
   * shouldAbort 用于取消：在每步之间检查，返回 true 则中止并回滚。
   */
  runBatch(
    tables: LocalTable[],
    shouldAbort?: () => boolean,
    onStep?: (done: number, total: number, tableName: string) => void,
  ): EngineRun {
    return this.execute(tables, true, shouldAbort, onStep);
  }

  /** 预览：走相同逻辑但回滚令牌库，不产生任何持久副作用 */
  previewBatch(tables: LocalTable[]): EngineRun {
    return this.execute(tables, false);
  }

  /**
   * 异步批量：每处理完一张表让出事件循环并检查取消信号，
   * 取消或失败都会回滚令牌库，已产生的内存结果一并丢弃。
   */
  async runBatchAsync(
    tables: LocalTable[],
    signal?: AbortSignal,
    onStep?: (done: number, total: number, tableName: string) => void,
  ): Promise<EngineRun> {
    const registry = new CollisionRegistry();
    const results: MaskedTableResult[] = [];
    this.vault.begin();
    try {
      for (let i = 0; i < tables.length; i++) {
        if (signal?.aborted) throw new BatchAbortedError();
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (signal?.aborted) throw new BatchAbortedError();
        results.push(this.maskTable(tables[i], registry));
        onStep?.(i + 1, tables.length, tables[i].name);
      }
      const newTokens = this.vault.commit();
      for (const r of results) r.newTokens = newTokens;
      return {
        results,
        newTokens,
        collisionsResolved: results.reduce((s, r) => s + r.collisionsResolved, 0),
        skippedMissing: results.reduce((s, r) => s + r.skippedMissing, 0),
      };
    } catch (err) {
      this.vault.rollback();
      throw err;
    }
  }

  private execute(
    tables: LocalTable[],
    commit: boolean,
    shouldAbort?: () => boolean,
    onStep?: (done: number, total: number, tableName: string) => void,
  ): EngineRun {
    const registry = new CollisionRegistry();
    const results: MaskedTableResult[] = [];
    this.vault.begin();
    try {
      tables.forEach((table, i) => {
        if (shouldAbort?.()) {
          throw new BatchAbortedError();
        }
        results.push(this.maskTable(table, registry));
        onStep?.(i + 1, tables.length, table.name);
      });
      const newTokens = commit ? this.vault.commit() : this.stagedTokens();
      if (!commit) this.vault.rollback();
      for (const r of results) r.newTokens = newTokens;
      return {
        results,
        newTokens,
        collisionsResolved: results.reduce((s, r) => s + r.collisionsResolved, 0),
        skippedMissing: results.reduce((s, r) => s + r.skippedMissing, 0),
      };
    } catch (err) {
      this.vault.rollback();
      throw err;
    }
  }

  /** 读取事务内新增令牌（不提交） */
  private stagedTokens(): VaultEntry[] {
    const committed = new Set(this.vault.entries().map((e) => `${e.role} ${e.original}`));
    return this.vault
      .stagedEntries()
      .filter((e) => !committed.has(`${e.role} ${e.original}`));
  }
}

export class BatchAbortedError extends Error {
  constructor() {
    super('批量应用已取消');
    this.name = 'BatchAbortedError';
  }
}

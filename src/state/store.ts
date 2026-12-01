import type {
  AppDatabase,
  Attachment,
  DocVersion,
  ReleaseSet,
  RuleConfig,
} from "../types.js";
import { buildSeedDatabase } from "../model/seed.js";
import { validateReleaseSet } from "../model/validate.js";

const STORAGE_KEY = "archive-release-builder:db:v1";

/** 存储适配：浏览器使用 localStorage，测试可注入内存实现。 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memoryStorage = new Map<string, string>();
const memoryAdapter: StorageLike = {
  getItem: (key) => memoryStorage.get(key) ?? null,
  setItem: (key, value) => {
    memoryStorage.set(key, value);
  },
};

function defaultStorage(): StorageLike {
  if (typeof localStorage !== "undefined") {
    return localStorage;
  }
  return memoryAdapter;
}

/** 全局状态事件。 */
export class StoreEvent extends Event {
  constructor(
    public readonly reason: string,
  ) {
    super("store-change", { bubbles: true, composed: true });
  }
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

/**
 * 单一数据源：包装 localStorage，所有变更通过方法进行并广播事件。
 * 不发起任何网络请求，刷新页面后数据仍保留。
 */
export class AppStore extends EventTarget {
  #db: AppDatabase;
  #storage: StorageLike;

  private constructor(db: AppDatabase, storage: StorageLike) {
    super();
    this.#db = db;
    this.#storage = storage;
  }

  static load(storage: StorageLike = defaultStorage()): AppStore {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return new AppStore(JSON.parse(raw) as AppDatabase, storage);
      } catch {
        console.warn("本地数据损坏，回退到示例数据。");
      }
    }
    const seeded = buildSeedDatabase();
    return new AppStore(seeded, storage);
  }

  #persist(): void {
    this.#storage.setItem(STORAGE_KEY, JSON.stringify(this.#db));
  }

  #emit(reason: string): void {
    this.#persist();
    this.dispatchEvent(new StoreEvent(reason));
  }

  get db(): AppDatabase {
    return clone(this.#db);
  }

  resetToSeed(): void {
    this.#db = buildSeedDatabase();
    this.#emit("reset");
  }

  clearAll(): void {
    this.#db = {
      versions: [],
      attachments: [],
      ruleConfigs: [],
      releaseSets: [],
    };
    this.#emit("clear");
  }

  exportJson(): string {
    return JSON.stringify(this.#db, null, 2);
  }

  importJson(text: string): void {
    const parsed = JSON.parse(text) as AppDatabase;
    if (
      !Array.isArray(parsed.versions) ||
      !Array.isArray(parsed.attachments) ||
      !Array.isArray(parsed.ruleConfigs) ||
      !Array.isArray(parsed.releaseSets)
    ) {
      throw new Error("数据结构不完整，缺少必需的集合字段。");
    }
    this.#db = parsed;
    this.#emit("import");
  }

  // ---- 文档版本 -------------------------------------------------------

  upsertVersion(version: DocVersion): void {
    const index = this.#db.versions.findIndex((item) => item.id === version.id);
    if (index >= 0) {
      this.#db.versions[index] = clone(version);
    } else {
      this.#db.versions.push(clone(version));
    }
    this.#emit("version-upsert");
  }

  /**
   * 删除版本：从版本库移除，但保留发布集合中的引用 ID。
   * 引用该版本的集合随即产生 DANGLING_VERSION 错误并进入失效状态，
   * 必须显式选择替代版本后才能恢复。
   */
  deleteVersion(versionId: string): void {
    this.#db.versions = this.#db.versions.filter(
      (item) => item.id !== versionId,
    );
    for (const set of this.#db.releaseSets) {
      if (set.versionRefs.some((ref) => ref.versionId === versionId)) {
        set.updatedAt = new Date().toISOString();
        if (set.status === "published") {
          set.status = "invalid";
        }
      }
    }
    this.#emit("version-delete");
  }

  // ---- 附件 -----------------------------------------------------------

  upsertAttachment(attachment: Attachment): void {
    const index = this.#db.attachments.findIndex(
      (item) => item.id === attachment.id,
    );
    if (index >= 0) {
      this.#db.attachments[index] = clone(attachment);
    } else {
      this.#db.attachments.push(clone(attachment));
    }
    this.#emit("attachment-upsert");
  }

  deleteAttachment(attachmentId: string): void {
    this.#db.attachments = this.#db.attachments.filter(
      (item) => item.id !== attachmentId,
    );
    this.#emit("attachment-delete");
  }

  // ---- 规则配置 -------------------------------------------------------

  upsertRuleConfig(rule: RuleConfig): void {
    const index = this.#db.ruleConfigs.findIndex(
      (item) => item.id === rule.id,
    );
    if (index >= 0) {
      this.#db.ruleConfigs[index] = clone(rule);
    } else {
      this.#db.ruleConfigs.push(clone(rule));
    }
    this.#emit("rule-upsert");
  }

  deleteRuleConfig(ruleId: string): void {
    this.#db.ruleConfigs = this.#db.ruleConfigs.filter(
      (item) => item.id !== ruleId,
    );
    this.#emit("rule-delete");
  }

  // ---- 发布集合 -------------------------------------------------------

  upsertReleaseSet(set: ReleaseSet): void {
    const index = this.#db.releaseSets.findIndex((item) => item.id === set.id);
    const stamped: ReleaseSet = {
      ...clone(set),
      updatedAt: new Date().toISOString(),
    };
    if (index >= 0) {
      const previous = this.#db.releaseSets[index];
      stamped.createdAt = previous.createdAt;
      if (previous.status === "published") {
        stamped.status = "draft";
        stamped.publishedAt = null;
        stamped.publishedSnapshot = [];
      }
      this.#db.releaseSets[index] = stamped;
    } else {
      this.#db.releaseSets.push(stamped);
    }
    this.#emit("release-upsert");
  }

  deleteReleaseSet(setId: string): void {
    this.#db.releaseSets = this.#db.releaseSets.filter(
      (item) => item.id !== setId,
    );
    this.#emit("release-delete");
  }

  /**
   * 用替代版本替换集合中的悬空引用。替换完成且无其它错误后，
   * 集合恢复可发布状态。
   */
  replaceVersionRef(
    setId: string,
    oldVersionId: string,
    newVersionId: string,
  ): void {
    const set = this.#db.releaseSets.find((item) => item.id === setId);
    if (!set) {
      return;
    }
    const ref = set.versionRefs.find(
      (item) => item.versionId === oldVersionId,
    );
    if (!ref) {
      return;
    }
    ref.versionId = newVersionId;
    ref.replacedFrom = oldVersionId;
    set.updatedAt = new Date().toISOString();
    if (set.status === "invalid") {
      const validation = validateReleaseSet(set, this.#db);
      if (!validation.hasDanglingVersion) {
        set.status = "draft";
      }
    }
    this.#emit("release-replace");
  }

  /** 发布：固化快照并记录时间。 */
  publish(setId: string): void {
    const set = this.#db.releaseSets.find((item) => item.id === setId);
    if (!set) {
      return;
    }
    const validation = validateReleaseSet(set, this.#db);
    if (!validation.publishable) {
      throw new Error("集合仍存在错误级问题，无法发布。");
    }
    set.status = "published";
    set.publishedAt = new Date().toISOString();
    set.publishedSnapshot = set.versionRefs.map((ref) => ref.versionId);
    this.#emit("release-publish");
  }
}

/** 进程内单例。 */
let singleton: AppStore | null = null;

export function getStore(): AppStore {
  if (!singleton) {
    singleton = AppStore.load();
  }
  return singleton;
}

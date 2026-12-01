import { test } from "node:test";
import assert from "node:assert/strict";
import type { StorageLike } from "../src/state/store.js";
import { AppStore } from "../src/state/store.js";
import { effectiveStatus, validateReleaseSet } from "../src/model/validate.js";

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test("验收流程：删除版本→集合失效→替代版本→恢复可发布", () => {
  const store = AppStore.load(memoryStorage());

  // 初始：合规集合可以发布。
  store.publish("rel-ok");
  let set = store.db.releaseSets.find((item) => item.id === "rel-ok")!;
  assert.equal(set.status, "published");
  assert.equal(validateReleaseSet(set, store.db).publishable, true);

  // 删除仍被引用的版本 a3：集合立即失效，发布被阻断。
  store.deleteVersion("a3");
  set = store.db.releaseSets.find((item) => item.id === "rel-ok")!;
  assert.equal(effectiveStatus(set, store.db), "invalid");
  const invalidResult = validateReleaseSet(set, store.db);
  assert.equal(invalidResult.hasDanglingVersion, true);
  assert.equal(invalidResult.publishable, false);
  assert.throws(() => store.publish("rel-ok"), /无法发布/);

  // 悬空引用保留原 ID，等待替换。
  assert.ok(
    set.versionRefs.some((ref) => ref.versionId === "a3"),
  );

  // 选择替代版本 a2（同文档祖先链上的存活版本）后恢复。
  store.replaceVersionRef("rel-ok", "a3", "a2");
  set = store.db.releaseSets.find((item) => item.id === "rel-ok")!;
  assert.equal(effectiveStatus(set, store.db), "draft");
  const restored = validateReleaseSet(set, store.db);
  assert.equal(restored.hasDanglingVersion, false);
  assert.equal(restored.publishable, true);

  // 恢复后可以重新发布。
  store.publish("rel-ok");
  set = store.db.releaseSets.find((item) => item.id === "rel-ok")!;
  assert.equal(set.status, "published");
  assert.deepEqual(set.publishedSnapshot, ["a2", "b2"]);
});

test("替代版本解决悬空引用后，剩余的祖先类问题仍然可见", () => {
  const store = AppStore.load(memoryStorage());
  // 构造线性链集合 p1 + p2（无祖先问题），删除 p1 后悬空失效；
  // 用分叉版本 p1x 替代后悬空消失，但 p1x 与 p2 互不为祖先，分叉错误仍在。
  const linear = store.db.releaseSets.find(
    (item) => item.id === "rel-loose",
  )!;
  store.upsertReleaseSet({
    ...linear,
    id: "rel-lineage",
    ruleConfigId: "rule-strict",
    versionRefs: [{ versionId: "p1" }, { versionId: "p2" }],
    attachmentIds: [],
  });
  store.deleteVersion("p1");
  const before = store.db.releaseSets.find(
    (item) => item.id === "rel-lineage",
  )!;
  assert.equal(validateReleaseSet(before, store.db).hasDanglingVersion, true);

  store.replaceVersionRef("rel-lineage", "p1", "p1x");
  const after = store.db.releaseSets.find(
    (item) => item.id === "rel-lineage",
  )!;
  const result = validateReleaseSet(after, store.db);
  assert.equal(result.hasDanglingVersion, false);
  assert.ok(result.issues.some((item) => item.code === "ANCESTRY_BRANCH"));
  assert.equal(result.publishable, false);
});

test("数据通过存储适配持久化并可重新加载", () => {
  const storage = memoryStorage();
  const first = AppStore.load(storage);
  first.deleteVersion("a3");
  const reloaded = AppStore.load(storage);
  assert.ok(!reloaded.db.versions.some((item) => item.id === "a3"));
  const set = reloaded.db.releaseSets.find((item) => item.id === "rel-ok")!;
  assert.equal(validateReleaseSet(set, reloaded.db).hasDanglingVersion, true);
});

test("导入结构不完整的 JSON 时抛出错误", () => {
  const store = AppStore.load(memoryStorage());
  assert.throws(
    () => store.importJson(JSON.stringify({ versions: [] })),
    /数据结构不完整/,
  );
});

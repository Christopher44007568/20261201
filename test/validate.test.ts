import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeedDatabase } from "../src/model/seed.js";
import { effectiveStatus, validateReleaseSet } from "../src/model/validate.js";
import type { AppDatabase, ReleaseSet, RuleMode } from "../src/types.js";

function findSet(db: AppDatabase, id: string): ReleaseSet {
  const set = db.releaseSets.find((item) => item.id === id);
  assert.ok(set);
  return set as ReleaseSet;
}

test("种子数据中的合规集合可发布且无错误", () => {
  const db = buildSeedDatabase();
  const result = validateReleaseSet(findSet(db, "rel-ok"), db);
  assert.equal(result.errorCount, 0);
  assert.equal(result.publishable, true);
  assert.equal(result.hasDanglingVersion, false);
});

test("分叉分支触发 ANCESTRY_BRANCH 错误", () => {
  const db = buildSeedDatabase();
  const result = validateReleaseSet(findSet(db, "rel-branch"), db);
  assert.ok(result.issues.some((item) => item.code === "ANCESTRY_BRANCH"));
  assert.equal(result.publishable, false);
});

test("宽松规则关闭祖先检查后分叉不再阻断", () => {
  const db = buildSeedDatabase();
  const result = validateReleaseSet(findSet(db, "rel-loose"), db);
  assert.ok(
    !result.issues.some((item) => item.code === "ANCESTRY_BRANCH"),
  );
});

test("相同附件指纹产生重复内容警告", () => {
  const db = buildSeedDatabase();
  const result = validateReleaseSet(findSet(db, "rel-branch"), db);
  assert.ok(result.issues.some((item) => item.code === "DUP_ATTACHMENT"));
});

test("依赖缺失被识别为 MISSING_DEPENDENCY", () => {
  const db = buildSeedDatabase();
  const set: ReleaseSet = {
    ...findSet(db, "rel-ok"),
    id: "rel-dep",
    versionRefs: [{ versionId: "b1" }],
  };
  const result = validateReleaseSet(set, db);
  assert.ok(
    result.issues.some((item) => item.code === "MISSING_DEPENDENCY"),
  );
  assert.equal(result.publishable, false);
});

test("后代版本可以满足最低版本依赖", () => {
  const db = buildSeedDatabase();
  const set: ReleaseSet = {
    ...findSet(db, "rel-ok"),
    id: "rel-dep-ok",
    versionRefs: [{ versionId: "b1" }, { versionId: "a3" }],
  };
  const result = validateReleaseSet(set, db);
  assert.ok(
    !result.issues.some((item) => item.code === "MISSING_DEPENDENCY"),
  );
});

test("规则关闭为 off 时对应问题不再产生", () => {
  const db = buildSeedDatabase();
  const rule = db.ruleConfigs.find((item) => item.id === "rule-strict")!;
  rule.duplicateContent = "off" as RuleMode;
  const result = validateReleaseSet(findSet(db, "rel-branch"), db);
  assert.ok(!result.issues.some((item) => item.code === "DUP_ATTACHMENT"));
});

test("删除版本后悬空引用使集合失效且不可发布", () => {
  const db = buildSeedDatabase();
  db.versions = db.versions.filter((item) => item.id !== "a3");
  const set = findSet(db, "rel-ok");
  const result = validateReleaseSet(set, db);
  assert.equal(result.hasDanglingVersion, true);
  assert.ok(result.issues.some((item) => item.code === "DANGLING_VERSION"));
  assert.equal(result.publishable, false);
  assert.equal(effectiveStatus(set, db), "invalid");
});

test("删除的附件产生 DANGLING_ATTACHMENT", () => {
  const db = buildSeedDatabase();
  db.attachments = db.attachments.filter((item) => item.id !== "att-4");
  const result = validateReleaseSet(findSet(db, "rel-ok"), db);
  assert.ok(result.issues.some((item) => item.code === "DANGLING_ATTACHMENT"));
});

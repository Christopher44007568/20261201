import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_PROJECT } from "../data/demo-project";
import type { MappingRule } from "../types";
import { parseDimensions, runMigration, validateImportedProject } from "./engine";
import { buildMigrationReport } from "./report";
import { createDefaultRules, REQUIRED_FIELD_MAP } from "./rules";

const RUN_AT = new Date("2026-12-01T08:00:00.000Z");

function migrate(rules: MappingRule[] = createDefaultRules()) {
  return runMigration(structuredClone(DEMO_PROJECT), rules, RUN_AT);
}

test("迁移前后的记录总数与必填字段计数保持一致", () => {
  const result = migrate();

  assert.equal(result.summary.sourceRecords, DEMO_PROJECT.records.length);
  assert.equal(result.summary.targetRecords, DEMO_PROJECT.records.length);
  assert.equal(result.summary.sourceRequired, result.summary.targetRequired);
  assert.equal(
    result.summary.targetRequired,
    DEMO_PROJECT.records.length * REQUIRED_FIELD_MAP.length,
  );
  assert.equal(result.summary.requiredCapacity, result.summary.targetRequired);
  assert.ok(result.validations.every((check) => check.passed));
});

test("缺失的可选字段按规则补入默认值", () => {
  const result = migrate();
  const withoutDescription = DEMO_PROJECT.records.find(
    (record) => record.description === undefined,
  );
  const withoutDonor = DEMO_PROJECT.records.find(
    (record) => record.donor === undefined,
  );
  const withoutImage = DEMO_PROJECT.records.find(
    (record) => record.imagePath === undefined,
  );

  assert.ok(withoutDescription);
  assert.ok(withoutDonor);
  assert.ok(withoutImage);

  const descriptionRecord = result.project.records.find(
    (record) => record.accessionNo === withoutDescription.inventoryId,
  );
  const donorRecord = result.project.records.find(
    (record) => record.accessionNo === withoutDonor.inventoryId,
  );
  const mediaRecord = result.project.records.find(
    (record) => record.accessionNo === withoutImage.inventoryId,
  );

  assert.equal(descriptionRecord?.description, "暂无详细著录。");
  assert.equal(donorRecord?.acquisition.donor, "来源待考");
  assert.equal(mediaRecord?.media.primary, "");
  assert.ok(result.summary.defaultsApplied >= 3);
  assert.ok(result.defaultStats.some((stat) => stat.label === "详细描述"));
});

test("枚举值改名并保留中文展示语义", () => {
  const result = migrate();
  const first = result.project.records[0];

  assert.equal(first?.category, "CERAMICS");
  assert.equal(first?.condition.grade, "GOOD");
  assert.ok(result.summary.enumRenames > 0);
  assert.ok(
    result.recordDiffs[0]?.fields.some(
      (field) => field.kind === "renamed" && field.label === "藏品类别",
    ),
  );
});

test("关键词数组稳定排序、去重并标记顺序变更", () => {
  const result = migrate();
  const source = DEMO_PROJECT.records.find(
    (record) => record.inventoryId === "HLM-0024",
  );
  const target = result.project.records.find(
    (record) => record.accessionNo === "HLM-0024",
  );

  assert.ok(source?.keywords);
  assert.ok(target);
  assert.equal(target.keywords.length, new Set(source.keywords).size);
  assert.deepEqual(
    target.keywords,
    [...new Set(source.keywords)].sort((a, b) => a.localeCompare(b, "zh-CN")),
  );
  assert.notDeepEqual(target.keywords, source.keywords);
  assert.ok(result.summary.reorderedArrays > 0);
  assert.ok(
    result.recordDiffs
      .flatMap((diff) => diff.fields)
      .some((field) => field.kind === "reordered"),
  );
});

test("丢弃字段不会进入新版记录，并记录影响数量", () => {
  const result = migrate();
  const first = result.project.records[0] as unknown as Record<string, unknown>;

  assert.equal("internalNotes" in first, false);
  assert.equal("legacyOwner" in first, false);
  assert.ok(result.summary.discardedValues > 0);
  assert.deepEqual(
    result.discardStats.map((stat) => stat.path).sort(),
    ["internalNotes", "legacyOwner"],
  );
});

test("尺寸拆分与日期标准化生成结构化新版值", () => {
  const parsed = parseDimensions("通高 28.5cm；口径 124mm；底径 9.8cm");
  assert.equal(parsed.parsedCount, 3);
  assert.equal(parsed.dimensions.height?.value, 28.5);
  assert.equal(parsed.dimensions.mouthDiameter?.value, 12.4);
  assert.equal(parsed.dimensions.baseDiameter?.value, 9.8);

  const result = migrate();
  const first = result.project.records[0];
  assert.equal(first?.acquisition.date, "2018-06-12");
  assert.equal(first?.dimensions.height?.value, 28.5);
  assert.ok(result.summary.irreversibleChanges > 0);
});

test("停用必填规则会触发必填字段计数不一致", () => {
  const rules = createDefaultRules().map((rule) =>
    rule.id === "title" ? { ...rule, enabled: false } : rule,
  );
  const result = migrate(rules);
  const requiredCheck = result.validations.find(
    (check) => check.id === "required",
  );

  assert.equal(requiredCheck?.passed, false);
  assert.notEqual(result.summary.sourceRequired, result.summary.targetRequired);
});

test("迁移报告包含计数、映射与不可逆变更", () => {
  const result = migrate();
  const report = buildMigrationReport(
    result,
    DEMO_PROJECT,
    createDefaultRules(),
  );

  assert.match(report, /藏品著录迁移报告/);
  assert.match(report, /记录总数/);
  assert.match(report, /必填字段计数一致/);
  assert.match(report, /字段级映射/);
  assert.match(report, /不可逆变更/);
  assert.match(report, /丢弃字段/);
  assert.match(report, /陶瓷 → CERAMICS/);
});

test("导入校验拒绝缺少 records 的项目", () => {
  assert.equal(validateImportedProject({ schema: "legacy" }), false);
  assert.equal(validateImportedProject(DEMO_PROJECT), true);
});

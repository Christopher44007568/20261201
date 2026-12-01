import { readFileSync } from "node:fs";
import { parseConfig, dumpConfig } from "../dist/yaml.js";
import { buildPlan, applyPlan } from "../dist/migration.js";
import { validateConfig } from "../dist/validator.js";
import { VirtualFileStore, bytesEqual } from "../dist/store.js";

let failures = 0;
function check(name, condition) {
  if (condition) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${name}`);
  }
}

const samplePath = new URL("../samples/legacy-batch.yaml", import.meta.url);
const originalText = readFileSync(samplePath, "utf8");

console.log("1. 解析含嵌套条件和空数组的样例");
const legacy = parseConfig(originalText);
const steps = legacy.experiment.steps;
check("样例包含 3 个步骤", steps.length === 3);
check(
  "存在嵌套条件（then.params.conditions）",
  Array.isArray(steps[0].conditions[1].then.params.conditions),
);
check("存在空数组 tags: []", Array.isArray(steps[0].tags) && steps[0].tags.length === 0);
check("存在空数组 conditions: []", Array.isArray(steps[1].conditions) && steps[1].conditions.length === 0);

console.log("2. 生成变更计划");
const plan = buildPlan(legacy);
const kinds = new Set(plan.map((op) => op.kind));
check("识别字段废弃（rename: version/strategy）", kinds.has("rename"));
check("识别单位迁移（unit-convert: timeout/memory/duration）", kinds.has("unit-convert"));
check("识别废弃字段移除（remove-deprecated: debug）", kinds.has("remove-deprecated"));
check("识别结构迁移（move: retries）", kinds.has("move"));
check("计划共 8 项操作", plan.length === 8);

console.log("3. 执行转换并由内置校验器重新读取");
const converted = applyPlan(legacy, plan);
const yamlOut = dumpConfig(converted);
const reparsed = parseConfig(yamlOut);
const report = validateConfig(reparsed);
if (!report.ok) console.error("  校验问题：", JSON.stringify(report.issues, null, 2));
check("校验器重新读取转换结果：通过", report.ok);
check("schemaVersion 升级为 2", reparsed.experiment.schemaVersion === 2);
check("timeout 300s → timeoutMs 300000", reparsed.experiment.limits.timeoutMs === 300000);
check("memory 512MB → memoryBytes 536870912", reparsed.experiment.limits.memoryBytes === 536870912);
check("duration 5s → durationMs 5000", reparsed.experiment.steps[1].durationMs === 5000);
check("delay → delayMs 1500", reparsed.experiment.steps[0].delayMs === 1500);
check("strategy → mode", reparsed.experiment.mode === "linear");
check("debug 已移除", !("debug" in reparsed.experiment));

console.log("4. 嵌套条件与空数组在转换后保留");
const outSteps = reparsed.experiment.steps;
check("嵌套条件保留", outSteps[0].conditions[1].then.params.conditions.length === 2);
check("空数组 tags 保留", Array.isArray(outSteps[0].tags) && outSteps[0].tags.length === 0);
check("空数组 conditions 保留", Array.isArray(outSteps[1].conditions) && outSteps[1].conditions.length === 0);
check("空数组 extraArgs 保留", Array.isArray(outSteps[2].extraArgs) && outSteps[2].extraArgs.length === 0);

console.log("5. 默认值变化场景（缺省字段）");
const minimal = parseConfig("experiment:\n  name: mini\n  version: 1\n  timeout: 10\n  memory: 1\n  steps: []\n");
const minimalPlan = buildPlan(minimal);
check(
  "缺省 retries 产生默认值变化操作",
  minimalPlan.some((op) => op.kind === "default-change" && op.path === "experiment.retries"),
);
check(
  "缺省 strategy 产生默认值变化操作",
  minimalPlan.some((op) => op.kind === "default-change" && op.path === "experiment.strategy"),
);
const minimalOut = applyPlan(minimal, minimalPlan);
check("retries 新默认值 2 生效", minimalOut.experiment.limits.retries === 2);
check("mode 新默认值 adaptive 生效", minimalOut.experiment.mode === "adaptive");
check("最小样例转换结果通过校验", validateConfig(minimalOut).ok);

console.log("6. 回滚后与原文件逐字节一致");
const store = new VirtualFileStore();
await store.loadOriginal("legacy-batch.yaml", originalText);
await store.writeConverted(yamlOut);
check("转换后内容与原文件不同", !bytesEqual(store.getCurrent().content, originalText));
const { restored, byteIdentical } = await store.rollback();
check("回滚结果逐字节一致（哈希+逐字节比对）", byteIdentical);
check("回滚内容与原始文件完全相等", restored.content === originalText);
check("回滚后字节数一致", restored.byteLength === new TextEncoder().encode(originalText).length);

console.log(failures === 0 ? "\n全部验收测试通过。" : `\n${failures} 项测试失败。`);
process.exit(failures === 0 ? 0 : 1);

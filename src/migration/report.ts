import type { MappingRule, MigrationResult, OldProject } from "../types";
import { RULE_KIND_LABELS } from "./rules";

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Shanghai",
  }).format(new Date(iso));
}

export function buildMigrationReport(
  result: MigrationResult,
  source: OldProject,
  rules: MappingRule[],
): string {
  const { summary, validations } = result;
  const checks = validations
    .map(
      (check) =>
        `- ${check.passed ? "通过" : "未通过"}｜**${check.label}**：${check.detail}`,
    )
    .join("\n");
  const mappingRows = rules
    .map(
      (rule) =>
        `| ${rule.enabled ? "启用" : "停用"} | \`${rule.sourcePath}\` | ${
          rule.targetPath ? `\`${rule.targetPath}\`` : "—"
        } | ${RULE_KIND_LABELS[rule.kind]} | ${rule.required ? "是" : "否"} | ${
          rule.irreversible ? "是" : "否"
        } |`,
    )
    .join("\n");
  const defaults = result.defaultStats.length
    ? result.defaultStats
        .map(
          (stat) =>
            `- ${stat.label}（\`${stat.path}\`）：补全 ${stat.count} 条记录`,
        )
        .join("\n")
    : "- 无默认值补全";
  const discards = result.discardStats.length
    ? result.discardStats
        .map(
          (stat) =>
            `- ${stat.label}（\`${stat.path}\`）：丢弃 ${stat.count} 条记录的值`,
        )
        .join("\n")
    : "- 无字段丢弃";
  const enumMappings = rules
    .filter(
      (rule) => rule.enabled && rule.kind === "enum" && rule.enumMap,
    )
    .map(
      (rule) =>
        `- **${rule.label}**：${Object.entries(rule.enumMap ?? {})
          .map(([source, target]) => `${source} → ${target}`)
          .join("；")}`,
    )
    .join("\n");
  const recordRows = result.recordDiffs
    .map(
      (diff) =>
        `| \`${diff.recordId}\` | ${diff.title} | ${diff.changedCount} | ${diff.fields
          .map((field) => field.label)
          .join("、")} |`,
    )
    .join("\n");
  const warnings = result.warnings.length
    ? result.warnings.map((warning) => `- ${warning}`).join("\n")
    : "- 无";

  return `# 藏品著录迁移报告

> 由本地迁移工作台生成，全程未连接网络、后端或外部账号。

| 项目 | 内容 |
| --- | --- |
| 来源机构 | ${source.museum.name}（${source.museum.code}） |
| 旧版 Schema | \`${source.schema}\` |
| 新版 Schema | \`${result.project.schemaVersion}\` |
| 试运行时间 | ${formatTime(result.runAt)} |
| 源文件导出时间 | ${formatTime(source.exportedAt)} |

## 验收计数

| 指标 | 迁移前 | 迁移后 | 结果 |
| --- | ---: | ---: | --- |
| 记录总数 | ${summary.sourceRecords} | ${summary.targetRecords} | ${
    summary.sourceRecords === summary.targetRecords ? "一致" : "不一致"
  } |
| 已填必填字段 | ${summary.sourceRequired} | ${summary.targetRequired} | ${
    summary.sourceRequired === summary.targetRequired ? "一致" : "不一致"
  } |
| 必填容量 | ${summary.requiredCapacity} | ${summary.requiredCapacity} | ${
    summary.targetRequired === summary.requiredCapacity ? "完整" : "有缺失"
  } |

## 校验结果

${checks}

## 迁移动作

- 默认值补全：${summary.defaultsApplied} 处
- 丢弃字段值：${summary.discardedValues} 处
- 枚举值改名：${summary.enumRenames} 处
- 数组顺序调整：${summary.reorderedArrays} 条记录
- 不可逆变更：${summary.irreversibleChanges} 处

### 默认值

${defaults}

### 丢弃字段

${discards}

### 枚举值改名

${enumMappings || "- 无枚举值改名"}

### 不可逆变更

- 尺寸自由文本拆分为结构化尺寸，原始标点、空格与排列顺序不再保留。
- 关键词数组排序并去重，旧数组顺序不再保留。
- 内部备注与旧系统责任人字段不进入新版，无法从迁移结果中恢复。

## 字段级映射

| 状态 | 旧字段 | 新字段 | 变换 | 必填 | 不可逆 |
| --- | --- | --- | --- | :---: | :---: |
${mappingRows}

## 逐条记录差异

| 馆藏编号 | 名称 | 变更项 | 变更字段 |
| --- | --- | ---: | --- |
${recordRows}

## 提示与警告

${warnings}

---

报告结束。迁移数据仅存在于当前浏览器的内存与本地下载文件中。
`;
}

export function downloadText(
  filename: string,
  content: string,
  type: string,
): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function reportFilename(result: MigrationResult): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Shanghai",
  }).formatToParts(new Date(result.runAt));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `藏品迁移报告_${value("year")}-${value("month")}-${value("day")}.md`;
}

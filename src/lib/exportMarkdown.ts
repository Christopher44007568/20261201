import {
  ENVIRONMENT_IDS,
  type EnvironmentSnapshot,
  type MergedWorkspace,
} from "../types";

type SnapshotMap = Partial<
  Record<(typeof ENVIRONMENT_IDS)[number], EnvironmentSnapshot>
>;

function preferred<T>(
  values: Partial<Record<(typeof ENVIRONMENT_IDS)[number], T>>,
): T | undefined {
  return values.prod ?? values.staging ?? values.dev;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

export function buildMergedMarkdown(
  workspace: MergedWorkspace,
  snapshots: SnapshotMap,
): string {
  const title = snapshots.prod?.document.title ?? "API 文档";
  const lines: string[] = [
    `# ${title} · 合并稿`,
    "",
    "> 由 Spectra 在浏览器本地生成。描述与参数优先采用正式版本。",
    "",
  ];

  for (const endpoint of workspace.endpoints) {
    lines.push(
      `## ${endpoint.method} ${endpoint.path}${endpoint.title ? ` — ${endpoint.title}` : ""}`,
      "",
      "### 描述",
      "",
      preferred(endpoint.descriptions) || "暂无描述。",
      "",
      "### 参数",
      "",
    );

    if (endpoint.parameters.length) {
      lines.push(
        "| 参数 | 位置 | 类型 | 必填 | 说明 |",
        "| --- | --- | --- | --- | --- |",
      );
      for (const parameter of endpoint.parameters) {
        const value = preferred(parameter.values);
        if (!value) continue;
        lines.push(
          `| ${escapeCell(parameter.name)} | ${escapeCell(value.location ?? "")} | ${escapeCell(value.type)} | ${escapeCell(value.required)} | ${escapeCell(value.description)} |`,
        );
      }
    } else {
      lines.push("该端点未声明请求参数。");
    }
    lines.push("");

    for (const example of endpoint.examples) {
      const value = preferred(example.values);
      if (!value) continue;
      lines.push(
        `### ${example.label}`,
        "",
        `\`\`\`${value.language || "text"}`,
        value.code,
        "```",
        "",
      );
    }

    if (endpoint.conflicts.length) {
      lines.push("### 待确认冲突", "");
      for (const conflict of endpoint.conflicts) {
        const values = conflict.values
          .map((item) => `${item.environment}: ${item.value}`)
          .join(" / ");
        lines.push(
          `- **${conflict.parameterName} · ${conflict.title}** — ${values}`,
        );
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

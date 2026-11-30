import { describe, expect, it } from "vitest";
import developmentRaw from "../data/development.md?raw";
import productionRaw from "../data/production.md?raw";
import stagingRaw from "../data/staging.md?raw";
import { diffText, changedLineNumbers } from "./diff";
import { mergeDocuments } from "./mergeDocuments";
import { parseDocument } from "./parseDocument";
import type { EnvironmentSnapshot } from "../types";

function snapshot(
  id: "dev" | "staging" | "prod",
  raw: string,
): EnvironmentSnapshot {
  return {
    id,
    fileName: `${id}.md`,
    raw,
    loadedAt: "2026-12-01T00:00:00.000Z",
    document: parseDocument(raw),
  };
}

function sampleWorkspace() {
  return mergeDocuments({
    dev: snapshot("dev", developmentRaw),
    staging: snapshot("staging", stagingRaw),
    prod: snapshot("prod", productionRaw),
  });
}

describe("parseDocument", () => {
  it("only recognizes endpoint headings outside fenced code blocks", () => {
    const markdown = [
      "# Fixture API",
      "",
      "## GET /real — Real endpoint",
      "",
      "### 描述",
      "",
      "真实描述。",
      "",
      "### 示例",
      "",
      "```bash",
      "## GET /fake — Not an endpoint",
      "### 参数",
      "| fake | string |",
      "- not a list outside code? no, this stays inside",
      "```",
      "",
      "## POST /real — Another endpoint",
      "",
      "### 描述",
      "",
      "第二个真实描述。",
    ].join("\n");

    const parsed = parseDocument(markdown);
    expect(parsed.endpoints.map((endpoint) => endpoint.id)).toEqual([
      "GET /real",
      "POST /real",
    ]);
    expect(parsed.endpoints[0].examples[0].code).toContain(
      "## GET /fake — Not an endpoint",
    );
    expect(parsed.endpoints[0].parameters).toHaveLength(0);
    expect(parsed.endpoints[0].description).toBe("真实描述。");
  });

  it("keeps Markdown-like characters verbatim inside sample code", () => {
    const parsed = parseDocument(developmentRaw);
    const users = parsed.endpoints.find(
      (endpoint) => endpoint.id === "GET /v1/users",
    );
    expect(users?.examples[0].code).toContain("# 注意");
    expect(users?.examples[0].code).toContain("##trace-dev");
    expect(users?.examples[0].code).toContain("- 不是列表项");
    expect(users?.examples[0].code).toContain("> 不是引用");
    expect(users?.description).not.toContain("curl");
  });
});

describe("mergeDocuments", () => {
  it("aligns endpoints by method and path", () => {
    const workspace = sampleWorkspace();
    expect(workspace.endpoints).toHaveLength(3);
    expect(workspace.endpoints[0]).toMatchObject({
      id: "GET /v1/users",
      method: "GET",
      path: "/v1/users",
    });
    expect(workspace.endpoints[0].availableIn).toEqual([
      "dev",
      "staging",
      "prod",
    ]);
  });

  it("creates separate conflicts for changed parameter type and description", () => {
    const workspace = sampleWorkspace();
    const endpoint = workspace.endpoints[0];
    const limit = endpoint.parameters.find(
      (parameter) => parameter.name === "limit",
    );

    expect(limit?.typeChanged).toBe(true);
    expect(limit?.descriptionChanged).toBe(true);
    expect(limit?.conflicts.map((conflict) => conflict.kind)).toEqual([
      "parameter-type",
      "parameter-description",
    ]);
    expect(limit?.conflicts[0].values).toEqual([
      { environment: "dev", value: "integer" },
      { environment: "staging", value: "string" },
      { environment: "prod", value: "number" },
    ]);
    expect(new Set(limit?.conflicts.map((conflict) => conflict.id)).size).toBe(
      2,
    );
    expect(workspace.summary.typeConflicts).toBe(1);
    expect(workspace.summary.descriptionConflicts).toBeGreaterThanOrEqual(1);
  });

  it("marks examples changed without normalizing code content", () => {
    const workspace = sampleWorkspace();
    const examples = workspace.endpoints[0].examples;
    expect(examples).toHaveLength(2);
    expect(examples.every((example) => example.changed)).toBe(true);
    expect(examples[0].values.dev?.code).toContain("##trace-dev");
    expect(examples[0].values.prod?.code).toContain("##trace-production");
  });
});

describe("diff helpers", () => {
  it("reports token-level additions and removals", () => {
    const parts = diffText("支持按角色筛选。", "支持按角色筛选与游标分页。");
    expect(parts.some((part) => part.type === "added")).toBe(true);
    expect(parts.map((part) => part.value).join("")).toContain("游标分页");
  });

  it("marks changed target code lines without parsing them as Markdown", () => {
    const changed = changedLineNumbers(
      'curl "https://api.test"\n# comment',
      'curl "https://api.test"\n# comment\n## GET /not-an-endpoint',
    );
    expect(changed.has(3)).toBe(true);
    expect(changed.has(2)).toBe(false);
  });
});

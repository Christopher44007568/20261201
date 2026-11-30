import type {
  ApiEndpoint,
  ApiParameter,
  CodeExample,
  ParsedDocument,
} from "../types";

const METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

type SectionKind = "description" | "parameters" | "examples" | "other";

interface Fence {
  marker: "`" | "~";
  length: number;
}

interface SectionBucket {
  description: string[];
  parameterLines: string[];
  exampleLines: string[];
}

interface PendingExample {
  id: string;
  label: string;
  language: string;
  code: string[];
}

function normalizeHeading(value: string): string {
  return value
    .replace(/[*_`#]/g, "")
    .replace(/[：:]/g, "")
    .trim()
    .toLowerCase();
}

function classifySection(value: string): SectionKind {
  const heading = normalizeHeading(value);
  if (
    ["描述", "接口说明", "说明", "description", "overview", "summary"].includes(
      heading,
    )
  ) {
    return "description";
  }
  if (
    [
      "参数",
      "请求参数",
      "查询参数",
      "路径参数",
      "参数表",
      "parameters",
      "request parameters",
      "query parameters",
    ].includes(heading)
  ) {
    return "parameters";
  }
  if (
    [
      "示例",
      "示例代码",
      "请求示例",
      "响应示例",
      "代码示例",
      "examples",
      "example",
    ].includes(heading)
  ) {
    return "examples";
  }
  return "other";
}

function parseFenceStart(line: string): Fence | null {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!match) return null;
  return {
    marker: match[1][0] as "`" | "~",
    length: match[1].length,
  };
}

function isFenceEnd(line: string, fence: Fence): boolean {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
  return (
    Boolean(match) &&
    match![1][0] === fence.marker &&
    match![1].length >= fence.length
  );
}

function parseEndpointHeading(
  line: string,
): { method: string; path: string; title: string } | null {
  const match = line.match(/^##\s+([A-Za-z]+)\s+(\S+)(?:\s+[-—–:]\s*(.*))?$/);
  if (!match || !METHODS.has(match[1].toUpperCase())) return null;
  return {
    method: match[1].toUpperCase(),
    path: match[2].replace(/\s+/g, ""),
    title: (match[3] ?? "").trim(),
  };
}

function cleanCell(value: string): string {
  return value
    .trim()
    .replace(/^`|`$/g, "")
    .replace(/\\\|/g, "|")
    .trim();
}

function splitTableRow(line: string): string[] {
  let value = line.trim();
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|")) value = value.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  let escaped = false;
  for (const character of value) {
    if (escaped) {
      current += character;
      escaped = false;
    } else if (character === "\\") {
      current += character;
      escaped = true;
    } else if (character === "|") {
      cells.push(cleanCell(current));
      current = "";
    } else {
      current += character;
    }
  }
  cells.push(cleanCell(current));
  return cells;
}

function isSeparatorRow(line: string): boolean {
  const cells = splitTableRow(line);
  return (
    cells.length > 0 &&
    cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s/g, "")))
  );
}

function headerIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((header) => {
    const normalized = normalizeHeading(header);
    return aliases.includes(normalized);
  });
}

function parseParameterTable(lines: string[]): ApiParameter[] {
  const rows = lines
    .map((line) => line.trim())
    .filter((line) => line.includes("|"));
  if (rows.length < 2) return [];

  const separatorIndex = rows.findIndex(isSeparatorRow);
  if (separatorIndex < 1) return [];

  const headers = splitTableRow(rows[separatorIndex - 1]).map(normalizeHeading);
  const nameIndex = headerIndex(headers, [
    "参数",
    "参数名",
    "名称",
    "字段",
    "name",
    "parameter",
    "field",
  ]);
  const typeIndex = headerIndex(headers, ["类型", "type", "数据类型"]);
  const requiredIndex = headerIndex(headers, [
    "必填",
    "必需",
    "required",
    "是否必填",
  ]);
  const descriptionIndex = headerIndex(headers, [
    "说明",
    "描述",
    "备注",
    "含义",
    "description",
    "notes",
  ]);
  const locationIndex = headerIndex(headers, [
    "位置",
    "参数位置",
    "in",
    "location",
  ]);

  return rows
    .slice(separatorIndex + 1)
    .filter((row) => !isSeparatorRow(row))
    .map(splitTableRow)
    .map((cells) => ({
      name: cleanCell(cells[nameIndex >= 0 ? nameIndex : 0] ?? ""),
      type: cleanCell(cells[typeIndex] ?? ""),
      required: cleanCell(cells[requiredIndex] ?? ""),
      description: cleanCell(cells[descriptionIndex] ?? ""),
      location:
        locationIndex >= 0 ? cleanCell(cells[locationIndex] ?? "") : undefined,
    }))
    .filter((parameter) => Boolean(parameter.name));
}

function parseExamples(lines: string[]): CodeExample[] {
  const examples: CodeExample[] = [];
  let index = 0;
  let label = "示例";
  let fence: Fence | null = null;
  let pending: PendingExample | null = null;

  for (const line of lines) {
    if (fence) {
      if (isFenceEnd(line, fence)) {
        if (pending) {
          examples.push({
            id: pending.id,
            label: pending.label,
            language: pending.language,
            code: pending.code.join("\n").replace(/\s+$/, ""),
          });
          pending = null;
        }
        fence = null;
      } else {
        pending?.code.push(line);
      }
      continue;
    }

    const headingMatch = line.match(/^#{3,6}\s+(.+?)\s*$/);
    if (headingMatch) {
      label = headingMatch[1].replace(/[*_`]/g, "").trim();
      continue;
    }

    const nextFence = parseFenceStart(line);
    if (nextFence) {
      fence = nextFence;
      const info = line.trim().slice(nextFence.length).trim();
      index += 1;
      pending = {
        id: `example-${index}`,
        label: label || "示例",
        language: info.split(/\s+/)[0] || "text",
        code: [],
      };
    }
  }

  return examples;
}

function trimBlankLines(lines: string[]): string {
  let start = 0;
  let end = lines.length;
  while (start < end && !lines[start].trim()) start += 1;
  while (end > start && !lines[end - 1].trim()) end -= 1;
  return lines.slice(start, end).join("\n").trim();
}

function finalizeEndpoint(
  endpoint: Omit<
    ApiEndpoint,
    "description" | "parameters" | "examples"
  > | null,
  bucket: SectionBucket | null,
): ApiEndpoint | null {
  if (!endpoint || !bucket) return null;
  return {
    ...endpoint,
    description: trimBlankLines(bucket.description),
    parameters: parseParameterTable(bucket.parameterLines),
    examples: parseExamples(bucket.exampleLines),
  };
}

export function parseDocument(raw: string): ParsedDocument {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const endpoints: ApiEndpoint[] = [];
  const warnings: string[] = [];
  let title = "";
  let endpoint: Omit<
    ApiEndpoint,
    "description" | "parameters" | "examples"
  > | null = null;
  let bucket: SectionBucket | null = null;
  let section: SectionKind = "other";
  let fence: Fence | null = null;

  const flush = () => {
    const parsed = finalizeEndpoint(endpoint, bucket);
    if (parsed) endpoints.push(parsed);
  };

  const ensureBucket = (): SectionBucket => {
    if (!bucket) {
      bucket = { description: [], parameterLines: [], exampleLines: [] };
    }
    return bucket;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (fence) {
      const target = ensureBucket();
      if (section === "description") target.description.push(line);
      if (section === "examples") target.exampleLines.push(line);
      if (isFenceEnd(line, fence)) fence = null;
      continue;
    }

    const nextFence = parseFenceStart(line);
    if (nextFence) {
      fence = nextFence;
      const target = ensureBucket();
      if (section === "description") target.description.push(line);
      if (section === "examples") target.exampleLines.push(line);
      continue;
    }

    if (!title) {
      const titleMatch = line.match(/^#\s+(.+?)\s*$/);
      if (titleMatch) {
        title = titleMatch[1].replace(/[*_`]/g, "").trim();
        continue;
      }
    }

    const endpointHeading = parseEndpointHeading(line);
    if (endpointHeading) {
      flush();
      endpoint = {
        id: `${endpointHeading.method} ${endpointHeading.path}`,
        method: endpointHeading.method,
        path: endpointHeading.path,
        title:
          endpointHeading.title ||
          endpointHeading.path.split("/").filter(Boolean).pop() ||
          endpointHeading.path,
        line: index + 1,
      };
      bucket = { description: [], parameterLines: [], exampleLines: [] };
      section = "other";
      continue;
    }

    const sectionHeading = line.match(/^#{3,6}\s+(.+?)\s*$/);
    if (sectionHeading && endpoint) {
      const nextSection = classifySection(sectionHeading[1]);
      if (nextSection !== "other") {
        section = nextSection;
        continue;
      }
      if (section === "examples" || section === "description") {
        const target = ensureBucket();
        if (section === "examples") target.exampleLines.push(line);
        if (section === "description") target.description.push(line);
        continue;
      }
    }

    const target = ensureBucket();
    if (section === "description") target.description.push(line);
    if (section === "parameters") target.parameterLines.push(line);
    if (section === "examples") target.exampleLines.push(line);
  }

  flush();

  if (title && endpoints.length === 0) {
    warnings.push("文档中未发现 “## METHOD /path” 格式的端点标题。");
  }

  return {
    title: title || "未命名 API 文档",
    endpoints,
    warnings,
  };
}

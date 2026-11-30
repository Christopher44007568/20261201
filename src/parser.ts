import type {
  ChangeEntry,
  ParseNote,
  ParsedSnippet,
} from "./types";
import { normalizeRef, uid } from "./util";

const TYPE_ALIASES: Record<string, string> = {
  added: "Added",
  add: "Added",
  "新增": "Added",
  "新功能": "Added",
  changed: "Changed",
  change: "Changed",
  "变更": "Changed",
  "修改": "Changed",
  "优化": "Changed",
  fixed: "Fixed",
  fix: "Fixed",
  "修复": "Fixed",
  removed: "Removed",
  remove: "Removed",
  "移除": "Removed",
  "删除": "Removed",
  deprecated: "Deprecated",
  "弃用": "Deprecated",
  security: "Security",
  "安全": "Security",
};

const VERSION_HEADING =
  /^##\s+(?:\[)?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)(?:\])?(?:\s*(?:[-–—|(])\s*(\d{4}-\d{2}-\d{2})\)?)?/i;
const TYPE_HEADING = /^###\s+(.+?)\s*#*\s*$/;
const ENTRY_LINE = /^[-*]\s+(.+)$/;
const DEPENDENCY =
  /(?:depends?\s*(?:on)?|requires?|after|依赖(?:于)?|取决于)\s*[:：]?\s*((?:#\d+[\s,，、和&]*)+)/gi;
const HASH_REF = /#(\d+)\b/g;

function canonicalType(heading: string): string {
  const normalized = heading.trim().toLowerCase();
  return TYPE_ALIASES[normalized] ?? heading.trim();
}

function cleanTitle(raw: string): string {
  let title = raw
    .replace(DEPENDENCY, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\(#\d+\)/g, " ")
    .replace(/\[#\d+\]/g, " ")
    .replace(/#\d+\b/g, " ")
    .replace(/\[\s*\]/g, " ")
    .replace(/【\s*】/g, " ")
    .replace(/[|｜]\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  title = title.replace(/^[\s:：,，;；-]+|[\s:：,，;；-]+$/g, "");
  return title;
}

function extractDependencies(raw: string): string[] {
  const refs = new Set<string>();
  for (const match of raw.matchAll(DEPENDENCY)) {
    const block = match[1] ?? "";
    for (const ref of block.matchAll(HASH_REF)) {
      refs.add(`#${normalizeRef(ref[0])}`);
    }
  }
  return [...refs];
}

function extractReference(raw: string, dependencies: string[]): string {
  const refs = [...raw.matchAll(HASH_REF)].map((match) => `#${match[1]}`);
  if (refs.length === 0) return "";
  const nonDependencies = refs.filter((ref) => !dependencies.includes(ref));
  return nonDependencies[0] ?? refs[0] ?? "";
}

function stripDetail(line: string): string {
  return line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim();
}

export function parseMarkdown(
  markdown: string,
  snippetId: string,
): ParsedSnippet {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const entries: ChangeEntry[] = [];
  const notes: ParseNote[] = [];
  const versionLabels: string[] = [];
  const versionDates: Record<string, string> = {};
  const seenHeadings = new Map<string, number>();
  const seenVersions = new Map<string, number>();

  let currentVersion = "";
  let currentType = "Changed";
  let currentEntry: ChangeEntry | null = null;
  let inFence = false;
  let inFrontmatter = false;

  lines.forEach((line, index) => {
    const lineNumber = index + 1;

    if (index === 0 && line.trim() === "---") {
      inFrontmatter = true;
      return;
    }
    if (inFrontmatter) {
      if (line.trim() === "---") inFrontmatter = false;
      return;
    }
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    const versionMatch = line.match(VERSION_HEADING);
    if (versionMatch) {
      currentVersion = versionMatch[1] ?? "";
      currentType = "Changed";
      currentEntry = null;
      if (!versionLabels.includes(currentVersion)) {
        versionLabels.push(currentVersion);
      }
      if (versionMatch[2]) versionDates[currentVersion] = versionMatch[2];

      const previousLine = seenVersions.get(currentVersion);
      if (previousLine) {
        notes.push({
          id: uid("note"),
          severity: "warning",
          code: "duplicate-heading",
          message: `版本标题 ${currentVersion} 在片段中重复出现（第 ${previousLine} 行与第 ${lineNumber} 行）。`,
          line: lineNumber,
          entryIds: [],
        });
      } else {
        seenVersions.set(currentVersion, lineNumber);
      }
      return;
    }

    const typeMatch = line.match(TYPE_HEADING);
    if (typeMatch) {
      currentType = canonicalType(typeMatch[1] ?? "");
      currentEntry = null;
      const key = `${currentVersion || "未归版本"}::${currentType}`;
      const previousLine = seenHeadings.get(key);
      if (previousLine) {
        notes.push({
          id: uid("note"),
          severity: "warning",
          code: "duplicate-heading",
          message: `"${currentType}" 标题在 ${currentVersion || "未归版本"} 中重复出现（第 ${previousLine} 行与第 ${lineNumber} 行）。`,
          line: lineNumber,
          entryIds: [],
        });
      } else {
        seenHeadings.set(key, lineNumber);
      }
      return;
    }

    if (/^#{1,6}\s+/.test(line)) {
      currentEntry = null;
      return;
    }

    const entryMatch = line.match(ENTRY_LINE);
    if (entryMatch) {
      const raw = entryMatch[1] ?? "";
      const dependsOn = extractDependencies(raw);
      const reference = extractReference(raw, dependsOn);
      const title = cleanTitle(raw);
      const entry: ChangeEntry = {
        id: uid("entry"),
        snippetId,
        sourceVersion: currentVersion || "未归版本",
        versionId: null,
        type: currentType,
        title: title || reference || "未命名变更",
        detail: "",
        reference,
        dependsOn,
        excluded: false,
        exclusionReason: "",
        line: lineNumber,
      };
      entries.push(entry);
      currentEntry = entry;
      if (!reference) {
        notes.push({
          id: uid("note"),
          severity: "warning",
          code: "missing-reference",
          message: `"${entry.title}" 没有引用编号，发布前应补充。`,
          line: lineNumber,
          entryIds: [entry.id],
        });
      }
      return;
    }

    if (currentEntry && /^\s+/.test(line)) {
      const detail = stripDetail(line);
      if (detail) {
        currentEntry.detail = [currentEntry.detail, detail]
          .filter(Boolean)
          .join(" ");
      }
      return;
    }

    if (!line.trim()) currentEntry = null;
  });

  return { entries, notes, versionLabels, versionDates };
}

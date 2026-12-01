import type {
  FilePreview,
  MatchPreview,
  ReplacementRule,
  TextFile,
} from "./types";

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function ruleFingerprint(rule: ReplacementRule): string {
  const source = JSON.stringify({
    mode: rule.mode,
    find: rule.find,
    replace: rule.replace,
    caseSensitive: rule.caseSensitive,
    multiline: rule.multiline,
    dotAll: rule.dotAll,
    contextEnabled: rule.contextEnabled,
    contextBefore: rule.contextEnabled ? rule.contextBefore : "",
    contextAfter: rule.contextEnabled ? rule.contextAfter : "",
  });

  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `rule-${(hash >>> 0).toString(36)}-${source.length}`;
}

export function buildMatcher(rule: ReplacementRule): RegExp {
  if (!rule.find) {
    throw new Error("请输入要查找的内容");
  }

  const core =
    rule.mode === "literal" ? escapeRegExp(rule.find) : rule.find;
  const before = rule.contextEnabled
    ? `(?<=${escapeRegExp(rule.contextBefore)})`
    : "";
  const after = rule.contextEnabled
    ? `(?=${escapeRegExp(rule.contextAfter)})`
    : "";
  const flags = [
    "g",
    rule.caseSensitive ? "" : "i",
    rule.multiline ? "m" : "",
    rule.dotAll ? "s" : "",
    "u",
  ].join("");

  try {
    return new RegExp(`${before}${core}${after}`, flags);
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    throw new Error(`正则表达式无效：${message}`);
  }
}

function isValidGroupIndex(index: number, match: RegExpMatchArray): boolean {
  return index > 0 && index < match.length;
}

export function expandReplacement(
  template: string,
  match: RegExpMatchArray,
  input: string,
): string {
  let output = "";
  let cursor = 0;

  while (cursor < template.length) {
    const dollar = template.indexOf("$", cursor);
    if (dollar === -1) {
      output += template.slice(cursor);
      break;
    }

    output += template.slice(cursor, dollar);
    const next = template[dollar + 1];

    if (next === "$") {
      output += "$";
      cursor = dollar + 2;
    } else if (next === "&") {
      output += match[0];
      cursor = dollar + 2;
    } else if (next === "`") {
      output += input.slice(0, match.index ?? 0);
      cursor = dollar + 2;
    } else if (next === "'") {
      output += input.slice((match.index ?? 0) + match[0].length);
      cursor = dollar + 2;
    } else if (next === "<") {
      const close = template.indexOf(">", dollar + 2);
      if (close === -1 || !match.groups) {
        output += "$";
        cursor = dollar + 1;
      } else {
        const name = template.slice(dollar + 2, close);
        output += match.groups[name] ?? "";
        cursor = close + 1;
      }
    } else if (next && /\d/.test(next)) {
      let digits = next;
      if (template[dollar + 2] && /\d/.test(template[dollar + 2])) {
        const two = Number(digits + template[dollar + 2]);
        if (isValidGroupIndex(two, match)) {
          digits += template[dollar + 2];
        }
      }
      const group = Number(digits);
      if (isValidGroupIndex(group, match)) {
        output += match[group] ?? "";
        cursor = dollar + 1 + digits.length;
      } else {
        output += `$${digits}`;
        cursor = dollar + 1 + digits.length;
      }
    } else {
      output += "$";
      cursor = dollar + 1;
    }
  }

  return output;
}

function lineStartsFor(content: string): number[] {
  const starts = [0];
  for (let index = 0; index < content.length; index += 1) {
    if (content[index] === "\n") {
      starts.push(index + 1);
    }
  }
  return starts;
}

function positionAt(starts: number[], offset: number): [number, number] {
  let low = 0;
  let high = starts.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (starts[middle] <= offset) {
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  const lineIndex = Math.max(0, high);
  return [lineIndex + 1, offset - starts[lineIndex] + 1];
}

function makeMatchPreview(
  content: string,
  match: RegExpMatchArray,
  index: number,
  rule: ReplacementRule,
  starts: number[],
): MatchPreview {
  const start = match.index ?? 0;
  const end = start + match[0].length;
  const lineStart = content.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const nextBreak = content.indexOf("\n", end);
  const lineEnd = nextBreak === -1 ? content.length : nextBreak;
  const snippetStart = Math.max(lineStart, start - 90);
  const snippetEnd = Math.min(lineEnd, end + 90);
  const [line, column] = positionAt(starts, start);
  const replacement =
    rule.mode === "regex"
      ? expandReplacement(rule.replace, match, content)
      : rule.replace;

  return {
    index,
    start,
    end,
    line,
    column,
    oldPrefix: content.slice(snippetStart, start),
    oldMatch: match[0],
    oldSuffix: content.slice(end, snippetEnd),
    newPrefix: content.slice(snippetStart, start),
    replacement,
    newSuffix: content.slice(end, snippetEnd),
    leadingEllipsis: snippetStart > lineStart,
    trailingEllipsis: snippetEnd < lineEnd,
  };
}

export function createFilePreview(
  file: TextFile,
  rule: ReplacementRule,
): FilePreview {
  const fingerprint = ruleFingerprint(rule);
  const appliedRule = file.appliedRules.find(
    (entry) =>
      entry.fingerprint === fingerprint && entry.afterContent === file.content,
  );

  if (appliedRule) {
    return {
      file,
      matches: [],
      contentAfter: file.content,
      applied: true,
      fingerprint,
    };
  }

  try {
    const matcher = buildMatcher(rule);
    const rawMatches = Array.from(file.content.matchAll(matcher));
    const starts = lineStartsFor(file.content);
    const matches = rawMatches.map((match, index) =>
      makeMatchPreview(file.content, match, index, rule, starts),
    );

    let contentAfter = "";
    let lastIndex = 0;
    for (const match of matches) {
      contentAfter += file.content.slice(lastIndex, match.start);
      contentAfter += match.replacement;
      lastIndex = match.end;
    }
    contentAfter += file.content.slice(lastIndex);

    return {
      file,
      matches,
      contentAfter,
      applied: false,
      fingerprint,
    };
  } catch (error) {
    return {
      file,
      matches: [],
      contentAfter: file.content,
      applied: false,
      fingerprint,
      error: error instanceof Error ? error.message : "规则运行失败",
    };
  }
}

export function createPreviews(
  files: TextFile[],
  rule: ReplacementRule,
): FilePreview[] {
  return files.map((file) => createFilePreview(file, rule));
}

export function ruleLabel(rule: ReplacementRule): string {
  const find = rule.find.length > 24 ? `${rule.find.slice(0, 24)}…` : rule.find;
  const replace =
    rule.replace.length > 24 ? `${rule.replace.slice(0, 24)}…` : rule.replace;
  return `${rule.mode === "regex" ? "正则" : "文本"} · ${find} → ${replace}`;
}

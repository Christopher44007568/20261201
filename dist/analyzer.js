const SPEAKER_LINE = /^([^\s：:]{1,24}?)[ \t]*[：:][ \t]*/;
function lineOf(content, offset) {
    let line = 1;
    for (let i = 0; i < offset && i < content.length; i++) {
        if (content[i] === "\n")
            line++;
    }
    return line;
}
function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/** 禁用标记：出现即需删除 */
export function findForbidden(file, tokens) {
    const out = [];
    for (const token of tokens) {
        const t = token.trim();
        if (!t)
            continue;
        const re = new RegExp(escapeRegExp(t), "g");
        let m;
        while ((m = re.exec(file.content)) !== null) {
            out.push({
                fileId: file.id,
                type: "forbidden",
                start: m.index,
                end: m.index + t.length,
                match: t,
                replacement: "",
                line: lineOf(file.content, m.index),
                note: "删除禁用标记",
            });
        }
    }
    return out;
}
/** 连续空白：行内 2+ 空格、制表符、行尾空白、3+ 连续换行 */
export function findWhitespace(file) {
    const out = [];
    const content = file.content;
    const push = (start, end, match, replacement, note) => {
        out.push({
            fileId: file.id,
            type: "whitespace",
            start,
            end,
            match,
            replacement,
            line: lineOf(content, start),
            note,
        });
    };
    let m;
    const reSpaces = /[^\S\n]{2,}/g;
    while ((m = reSpaces.exec(content)) !== null) {
        push(m.index, m.index + m[0].length, m[0], " ", "折叠为单个空格");
    }
    const reTrailing = /[^\S\n]+(?=\n)/g;
    while ((m = reTrailing.exec(content)) !== null) {
        push(m.index, m.index + m[0].length, m[0], "", "删除行尾空白");
    }
    const reBlankLines = /\n{3,}/g;
    while ((m = reBlankLines.exec(content)) !== null) {
        push(m.index, m.index + m[0].length, m[0], "\n\n", "折叠多余空行");
    }
    return out;
}
/**
 * 说话人标签：
 * - 对话文件中缺少标签的行（无法自动补全，replacement 为空串占位，仅提示）
 * - 标签后多余空格 / 半角冒号 → 规范化为「标签：内容」
 */
export function findSpeakerIssues(file) {
    const out = [];
    const lines = file.content.split("\n");
    const labelled = lines.filter((l) => SPEAKER_LINE.test(l)).length;
    const nonEmpty = lines.filter((l) => l.trim().length > 0).length;
    const isDialogue = nonEmpty > 0 && labelled / nonEmpty >= 0.5;
    let offset = 0;
    for (const line of lines) {
        const lineStart = offset;
        offset += line.length + 1;
        if (!line.trim())
            continue;
        const m = SPEAKER_LINE.exec(line);
        if (m) {
            const label = m[1];
            const afterLabel = line.slice(m[0].length);
            const normalized = `${label}：${afterLabel.replace(/^[ \t]+/, "")}`;
            if (normalized !== line) {
                out.push({
                    fileId: file.id,
                    type: "speaker",
                    start: lineStart,
                    end: lineStart + line.length,
                    match: line,
                    replacement: normalized,
                    line: lineOf(file.content, lineStart),
                    note: "规范标签格式（统一全角冒号、去除标签后多余空白）",
                });
            }
        }
        else if (isDialogue) {
            out.push({
                fileId: file.id,
                type: "speaker",
                start: lineStart,
                end: lineStart + line.length,
                match: line,
                replacement: line,
                line: lineOf(file.content, lineStart),
                note: "疑似缺少说话人标签（需人工确认，不参与批量修复）",
            });
        }
    }
    return out;
}
/** 词表大小写冲突：转录中的写法与词表规范写法仅大小写不同 */
export function findGlossaryCase(file, glossaries) {
    const out = [];
    const seen = new Set();
    for (const g of glossaries) {
        for (const raw of g.entries) {
            const entry = raw.trim();
            if (!entry || !/[a-zA-Z]/.test(entry))
                continue;
            const key = entry.toLowerCase();
            if (seen.has(key))
                continue;
            seen.add(key);
            const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(key)}(?![\\p{L}\\p{N}])`, "giu");
            let m;
            while ((m = re.exec(file.content)) !== null) {
                if (m[0] === entry)
                    continue;
                out.push({
                    fileId: file.id,
                    type: "glossaryCase",
                    start: m.index,
                    end: m.index + m[0].length,
                    match: m[0],
                    replacement: entry,
                    line: lineOf(file.content, m.index),
                    note: `词表规范写法：${entry}`,
                });
            }
        }
    }
    return out;
}
export function analyzeFile(file, glossaries, forbiddenTokens) {
    const all = [
        ...findForbidden(file, forbiddenTokens),
        ...findWhitespace(file),
        ...findSpeakerIssues(file),
        ...findGlossaryCase(file, glossaries),
    ];
    all.sort((a, b) => a.start - b.start || a.end - b.end);
    return all;
}
export function analyzeAll(files, glossaries, forbiddenTokens) {
    const map = new Map();
    for (const f of files)
        map.set(f.id, analyzeFile(f, glossaries, forbiddenTokens));
    return map;
}
export function groupByType(findings) {
    const map = new Map();
    for (const f of findings) {
        const arr = map.get(f.type) ?? [];
        arr.push(f);
        map.set(f.type, arr);
    }
    return map;
}

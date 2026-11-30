import { analyzeAll, groupByType } from "./analyzer.js";
import { applyFixes } from "./fixer.js";
import { clearState, loadState, saveState } from "./storage.js";
import { DEFAULT_FORBIDDEN_TOKENS, ISSUE_LABELS, } from "./types.js";
import { buildZip, textEntry } from "./zip.js";
/* ---------------- 状态 ---------------- */
let state = {
    files: [],
    glossaries: [],
    forbiddenTokens: [...DEFAULT_FORBIDDEN_TOKENS],
    fixes: [],
};
/** 最近一次质检结果（文件 id -> 发现列表） */
let lastFindings = new Map();
let idSeq = 0;
function nextId(prefix) {
    idSeq += 1;
    return `${prefix}-${Date.now().toString(36)}-${idSeq}`;
}
function persist() {
    saveState(state);
}
function includedFiles() {
    return state.files.filter((f) => f.included);
}
function includedFindings() {
    const out = [];
    for (const f of includedFiles()) {
        out.push(...(lastFindings.get(f.id) ?? []));
    }
    return out;
}
/* ---------------- DOM 工具 ---------------- */
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined)
        node.textContent = text;
    return node;
}
function must(id) {
    const node = document.getElementById(id);
    if (!node)
        throw new Error(`缺少元素 #${id}`);
    return node;
}
function escapeHtml(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
/** 把上下文渲染为 HTML，并高亮其中的命中片段 */
function highlightContext(context, match, hitClass) {
    const esc = escapeHtml(context);
    const escMatch = escapeHtml(match);
    if (!escMatch)
        return esc;
    const idx = esc.indexOf(escMatch);
    if (idx < 0)
        return esc;
    return (esc.slice(0, idx) +
        `<span class="${hitClass}">${escMatch}</span>` +
        esc.slice(idx + escMatch.length));
}
/* ---------------- 渲染：词表与禁用标记 ---------------- */
function renderGlossaries() {
    const box = must("glossary-list");
    box.innerHTML = "";
    if (state.glossaries.length === 0) {
        box.appendChild(el("div", "empty-note", "尚未导入词表（每行一个规范词条）。"));
        return;
    }
    for (const g of state.glossaries) {
        const row = el("div", "glossary-item");
        row.appendChild(el("span", "name", g.name));
        row.appendChild(el("span", "count", `${g.entries.length} 个词条`));
        const btn = el("button", "btn btn-small", "移除");
        btn.addEventListener("click", () => {
            state.glossaries = state.glossaries.filter((x) => x.id !== g.id);
            persist();
            renderAll();
        });
        row.appendChild(btn);
        box.appendChild(row);
    }
}
/* ---------------- 渲染：质检发现 ---------------- */
const TYPE_ORDER = ["forbidden", "whitespace", "speaker", "glossaryCase"];
function renderFindings() {
    const box = must("findings");
    box.innerHTML = "";
    const findings = includedFindings();
    if (lastFindings.size === 0) {
        box.appendChild(el("div", "empty-note", "尚未运行质检。"));
        return;
    }
    if (findings.length === 0) {
        box.appendChild(el("div", "empty-note", "已勾选文件未发现任何问题 ✓"));
        return;
    }
    const fileName = new Map(state.files.map((f) => [f.id, f.name]));
    const grouped = groupByType(findings);
    for (const type of TYPE_ORDER) {
        const items = grouped.get(type);
        if (!items || items.length === 0)
            continue;
        const fixable = items.filter((f) => f.replacement !== f.match);
        const group = el("div", "finding-group");
        const head = el("div", "finding-group-head");
        head.appendChild(el("span", "title", ISSUE_LABELS[type]));
        head.appendChild(el("span", "count", `${items.length} 处`));
        if (fixable.length < items.length) {
            head.appendChild(el("span", "hint", `其中 ${items.length - fixable.length} 处需人工确认`));
        }
        if (fixable.length > 0) {
            const fixBtn = el("button", "btn btn-small", `修复该类（${fixable.length} 处）`);
            fixBtn.addEventListener("click", () => fixByType(type));
            head.appendChild(fixBtn);
        }
        group.appendChild(head);
        const list = el("div", "finding-items");
        const shown = items.slice(0, 200);
        for (const f of shown) {
            const item = el("div", "finding-item");
            item.appendChild(el("span", "loc", `${fileName.get(f.fileId) ?? ""} 第 ${f.line} 行`));
            const ctx = contextAround(f);
            const span = document.createElement("span");
            span.innerHTML = highlightContext(ctx.context, ctx.match, "ctx-hit");
            item.appendChild(span);
            if (f.note)
                item.appendChild(el("div", "hint", f.note));
            list.appendChild(item);
        }
        if (items.length > shown.length) {
            list.appendChild(el("div", "finding-item", `… 其余 ${items.length - shown.length} 处省略`));
        }
        group.appendChild(list);
        box.appendChild(group);
    }
}
function contextAround(f) {
    const file = state.files.find((x) => x.id === f.fileId);
    if (!file)
        return { context: f.match, match: f.match };
    const R = 30;
    const from = Math.max(0, f.start - R);
    const to = Math.min(file.content.length, f.end + R);
    const prefix = from > 0 ? "…" : "";
    const suffix = to < file.content.length ? "…" : "";
    return {
        context: prefix + file.content.slice(from, to).replace(/\n/g, "⏎") + suffix,
        match: f.match.replace(/\n/g, "⏎"),
    };
}
/* ---------------- 渲染：统计 ---------------- */
function renderStats() {
    const box = must("stats");
    box.innerHTML = "";
    const files = includedFiles();
    const totalChars = files.reduce((s, f) => s + f.content.length, 0);
    const totalLines = files.reduce((s, f) => s + f.content.split("\n").length, 0);
    const openIssues = includedFindings().length;
    const fixCount = state.fixes.filter((fx) => files.some((f) => f.id === fx.fileId)).length;
    const cards = [
        ["纳入交付包文件", files.length],
        ["总字符数", totalChars],
        ["总行数", totalLines],
        ["待处理问题", lastFindings.size === 0 ? "未质检" : openIssues],
        ["已应用修复", fixCount],
    ];
    for (const [lbl, num] of cards) {
        const card = el("div", "stat-card");
        card.appendChild(el("div", "num", String(num)));
        card.appendChild(el("div", "lbl", lbl));
        box.appendChild(card);
    }
}
/* ---------------- 渲染：修复记录 ---------------- */
function renderFixLog() {
    const box = must("fix-log");
    box.innerHTML = "";
    if (state.fixes.length === 0) {
        box.appendChild(el("div", "empty-note", "暂无修复记录。"));
        return;
    }
    const recent = [...state.fixes].reverse().slice(0, 100);
    for (const fx of recent) {
        const entry = el("div", "fix-entry");
        const head = el("div", "head");
        head.appendChild(el("span", "ftype", ISSUE_LABELS[fx.type]));
        head.appendChild(el("span", "ffile", `${fx.fileName} · 第 ${fx.line} 行`));
        head.appendChild(el("span", "ftime", new Date(fx.time).toLocaleString()));
        entry.appendChild(head);
        const before = el("div", "diff-row diff-before");
        before.innerHTML =
            `<span class="tag">原文</span>` + highlightContext(fx.beforeContext, fx.beforeMatch, "ctx-hit");
        entry.appendChild(before);
        const after = el("div", "diff-row diff-after");
        after.innerHTML =
            `<span class="tag">修复</span>` + highlightContext(fx.afterContext, fx.afterMatch, "ctx-hit");
        entry.appendChild(after);
        box.appendChild(entry);
    }
    if (state.fixes.length > recent.length) {
        box.appendChild(el("div", "empty-note", `仅显示最近 ${recent.length} 条，完整记录见导出报告。`));
    }
}
/* ---------------- 动作：质检 / 修复 / 导出 ---------------- */
function runCheck() {
    lastFindings = analyzeAll(state.files, state.glossaries, state.forbiddenTokens);
    persist();
    renderAll();
}
const MAX_FIX_PASSES = 5;
/**
 * 多轮修复：同一行的不同问题（如标签格式 + 行内空白）区间会重叠，
 * 每轮修复后重新分析，直到没有可自动修复项或达到轮次上限。
 */
function runFixPasses(filterType) {
    for (let pass = 0; pass < MAX_FIX_PASSES; pass++) {
        const findingsMap = analyzeAll(state.files, state.glossaries, state.forbiddenTokens);
        const newRecords = [];
        for (const file of state.files) {
            let findings = findingsMap.get(file.id) ?? [];
            if (filterType)
                findings = findings.filter((f) => f.type === filterType);
            if (findings.length === 0)
                continue;
            const { content, records } = applyFixes(file, findings);
            file.content = content;
            newRecords.push(...records);
        }
        state.fixes.push(...newRecords);
        if (newRecords.length === 0)
            break;
    }
    runCheck();
}
function fixByType(type) {
    runFixPasses(type);
}
function fixAll() {
    runFixPasses(null);
}
function buildReport() {
    const files = includedFiles();
    const lines = [];
    lines.push("转录批次质检报告");
    lines.push(`生成时间：${new Date().toLocaleString()}`);
    lines.push("");
    lines.push(`交付文件数：${files.length}`);
    for (const f of files) {
        lines.push(`  - ${f.name}（${f.content.length} 字符）`);
    }
    lines.push("");
    lines.push(`词表：${state.glossaries.map((g) => `${g.name}(${g.entries.length})`).join("、") || "无"}`);
    lines.push(`禁用标记：${state.forbiddenTokens.join("、") || "无"}`);
    lines.push("");
    const openIssues = includedFindings().length;
    lines.push(`剩余待处理问题：${lastFindings.size === 0 ? "未质检" : openIssues}`);
    lines.push("");
    lines.push(`修复记录（共 ${state.fixes.length} 条，含原文上下文）：`);
    for (const fx of state.fixes) {
        lines.push("");
        lines.push(`[${ISSUE_LABELS[fx.type]}] ${fx.fileName} 第 ${fx.line} 行 @ ${fx.time}`);
        lines.push(`  原文：${fx.beforeContext}`);
        lines.push(`  修复：${fx.afterContext}`);
    }
    return lines.join("\n");
}
function exportPackage() {
    const entries = [];
    for (const f of includedFiles()) {
        entries.push(textEntry(`transcripts/${f.name}`, f.content));
    }
    entries.push(textEntry("质检报告.txt", buildReport()));
    const blob = buildZip(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `转录交付包-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/* ---------------- 导入 ---------------- */
function readAsText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
    });
}
async function importTranscripts(list) {
    if (!list)
        return;
    for (const file of Array.from(list)) {
        const text = await readAsText(file);
        state.files.push({
            id: nextId("file"),
            name: file.name,
            content: text,
            originalContent: text,
            included: true,
        });
    }
    persist();
    runCheck();
}
async function importGlossaries(list) {
    if (!list)
        return;
    for (const file of Array.from(list)) {
        const text = await readAsText(file);
        const entries = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l.length > 0);
        const g = { id: nextId("gloss"), name: file.name, entries };
        state.glossaries.push(g);
    }
    persist();
    runCheck();
}
/* ---------------- 示例数据 ---------------- */
function loadSample() {
    const sampleA = [
        "主持人：欢迎来到本期节目，今天我们聊聊 iphone 的新功能。",
        "嘉宾:  好的，我觉得 github 上的讨论很热烈。<unk>",
        "主持人：确实如此。  另外还有人提到 openai 的进展。",
        "",
        "",
        "",
        "这行忘记加说话人标签了",
        "嘉宾：好的，谢谢主持人。TODO",
    ].join("\n");
    const sampleB = [
        "甲：本次访谈围绕 kubernetes 部署展开。",
        "乙：我们在生产环境使用 KUBERNETES 已经三年了。",
        "甲：有没有遇到过[听不清]的情况？",
        "乙：偶尔会有，但总体可控。   ",
    ].join("\n");
    const glossary = ["iPhone", "GitHub", "OpenAI", "Kubernetes"].join("\n");
    state.files.push({
        id: nextId("file"),
        name: "访谈-01.txt",
        content: sampleA,
        originalContent: sampleA,
        included: true,
    }, {
        id: nextId("file"),
        name: "访谈-02.txt",
        content: sampleB,
        originalContent: sampleB,
        included: true,
    });
    state.glossaries.push({
        id: nextId("gloss"),
        name: "示例词表.txt",
        entries: glossary.split("\n"),
    });
    persist();
    runCheck();
}
/* ---------------- 初始化与事件绑定 ---------------- */
function renderAll() {
    renderGlossaries();
    renderFiles();
    renderFindings();
    renderStats();
    renderFixLog();
    must("btn-fix-all").disabled =
        includedFindings().filter((f) => f.replacement !== f.match).length === 0;
    must("btn-export").disabled = includedFiles().length === 0;
}
function bindEvents() {
    must("input-transcripts").addEventListener("change", (e) => {
        void importTranscripts(e.target.files);
        e.target.value = "";
    });
    must("input-glossaries").addEventListener("change", (e) => {
        void importGlossaries(e.target.files);
        e.target.value = "";
    });
    must("btn-sample").addEventListener("click", loadSample);
    must("btn-reset").addEventListener("click", () => {
        if (!confirm("确定清空全部文件、词表与修复记录？"))
            return;
        state = { files: [], glossaries: [], forbiddenTokens: [...DEFAULT_FORBIDDEN_TOKENS], fixes: [] };
        lastFindings = new Map();
        clearState();
        syncForbiddenTextarea();
        renderAll();
    });
    must("btn-run-check").addEventListener("click", runCheck);
    must("btn-fix-all").addEventListener("click", fixAll);
    must("btn-export").addEventListener("click", exportPackage);
    const textarea = must("forbidden-tokens");
    textarea.addEventListener("input", () => {
        state.forbiddenTokens = textarea.value
            .split("\n")
            .map((l) => l.trim())
            .filter((l) => l.length > 0);
        persist();
    });
    textarea.addEventListener("change", () => runCheck());
}
function syncForbiddenTextarea() {
    must("forbidden-tokens").value = state.forbiddenTokens.join("\n");
}
function init() {
    const saved = loadState();
    if (saved) {
        state = saved;
        // 恢复未提交的工作：重新计算质检结果以刷新统计与按钮状态
        lastFindings = analyzeAll(state.files, state.glossaries, state.forbiddenTokens);
    }
    syncForbiddenTextarea();
    bindEvents();
    renderAll();
}
init();
/* ---------------- 渲染：文件列表 ---------------- */
function countByType(fileId) {
    const map = new Map();
    for (const f of lastFindings.get(fileId) ?? []) {
        map.set(f.type, (map.get(f.type) ?? 0) + 1);
    }
    return map;
}
function renderFiles() {
    const box = must("file-list");
    box.innerHTML = "";
    if (state.files.length === 0) {
        box.appendChild(el("div", "empty-note", "尚未导入转录文件。"));
        return;
    }
    for (const f of state.files) {
        const row = el("div", "file-item" + (f.included ? "" : " excluded"));
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = f.included;
        checkbox.title = "是否纳入交付包与统计";
        checkbox.addEventListener("change", () => {
            f.included = checkbox.checked;
            persist();
            renderAll();
        });
        row.appendChild(checkbox);
        row.appendChild(el("span", "fname", f.name));
        const modified = f.content !== f.originalContent;
        row.appendChild(el("span", "meta", `${f.content.length} 字符 · ${f.content.split("\n").length} 行${modified ? " · 已修复" : ""}`));
        const badges = el("div", "badges");
        const counts = countByType(f.id);
        if (lastFindings.has(f.id)) {
            if (counts.size === 0) {
                badges.appendChild(el("span", "badge ok", "质检通过"));
            }
            else {
                for (const [type, n] of counts) {
                    badges.appendChild(el("span", "badge err", `${ISSUE_LABELS[type]} ${n}`));
                }
            }
        }
        if (modified)
            badges.appendChild(el("span", "badge warn", "有修复"));
        row.appendChild(badges);
        const revertBtn = el("button", "btn btn-small spacer-btn", "还原原文");
        revertBtn.disabled = !modified;
        revertBtn.addEventListener("click", () => {
            f.content = f.originalContent;
            persist();
            runCheck();
        });
        row.appendChild(revertBtn);
        const removeBtn = el("button", "btn btn-small", "移除");
        removeBtn.addEventListener("click", () => {
            state.files = state.files.filter((x) => x.id !== f.id);
            state.fixes = state.fixes.filter((x) => x.fileId !== f.id);
            lastFindings.delete(f.id);
            persist();
            renderAll();
        });
        row.appendChild(removeBtn);
        box.appendChild(row);
    }
}

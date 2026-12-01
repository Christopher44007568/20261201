import { isObject } from "./migration.js";
const VALID_MODES = ["linear", "adaptive", "grid", "random"];
const VALID_OPS = ["eq", "ne", "gt", "gte", "lt", "lte"];
const LEGACY_KEYS = ["version", "timeout", "memory", "strategy", "debug", "delay", "duration"];
function checkNoLegacyKeys(node, path, issues) {
    if (Array.isArray(node)) {
        node.forEach((item, i) => checkNoLegacyKeys(item, `${path}[${i}]`, issues));
        return;
    }
    if (!isObject(node))
        return;
    for (const [key, value] of Object.entries(node)) {
        if (LEGACY_KEYS.includes(key)) {
            issues.push({
                level: "error",
                path: path ? `${path}.${key}` : key,
                message: `残留旧版字段 "${key}"`,
            });
        }
        checkNoLegacyKeys(value, path ? `${path}.${key}` : key, issues);
    }
}
function validateConditions(step, path, issues) {
    if (!("conditions" in step))
        return;
    const conditions = step.conditions;
    if (!Array.isArray(conditions)) {
        issues.push({ level: "error", path: `${path}.conditions`, message: "conditions 必须是数组" });
        return;
    }
    conditions.forEach((cond, i) => {
        const cpath = `${path}.conditions[${i}]`;
        if (!isObject(cond)) {
            issues.push({ level: "error", path: cpath, message: "条件项必须是对象" });
            return;
        }
        if (!isObject(cond.when)) {
            issues.push({ level: "error", path: `${cpath}.when`, message: "缺少 when 子句" });
        }
        else {
            const when = cond.when;
            if (typeof when.metric !== "string") {
                issues.push({ level: "error", path: `${cpath}.when.metric`, message: "metric 必须是字符串" });
            }
            if (typeof when.op !== "string" || !VALID_OPS.includes(when.op)) {
                issues.push({
                    level: "error",
                    path: `${cpath}.when.op`,
                    message: `op 必须是 ${VALID_OPS.join("/")} 之一`,
                });
            }
            if (typeof when.value !== "number") {
                issues.push({ level: "error", path: `${cpath}.when.value`, message: "value 必须是数字" });
            }
        }
        if (!isObject(cond.then) || typeof cond.then.action !== "string") {
            issues.push({ level: "error", path: `${cpath}.then`, message: "then 子句缺少 action 字符串" });
        }
    });
}
export function validateConfig(config) {
    const issues = [];
    if (!isObject(config) || !isObject(config.experiment)) {
        issues.push({ level: "error", path: "experiment", message: "缺少 experiment 根对象" });
        return { ok: false, issues };
    }
    const exp = config.experiment;
    if (exp.schemaVersion !== 2) {
        issues.push({ level: "error", path: "experiment.schemaVersion", message: "schemaVersion 必须等于 2" });
    }
    if (typeof exp.name !== "string" || exp.name.length === 0) {
        issues.push({ level: "error", path: "experiment.name", message: "name 必须是非空字符串" });
    }
    if (typeof exp.mode !== "string" || !VALID_MODES.includes(exp.mode)) {
        issues.push({
            level: "error",
            path: "experiment.mode",
            message: `mode 必须是 ${VALID_MODES.join("/")} 之一`,
        });
    }
    if (!isObject(exp.limits)) {
        issues.push({ level: "error", path: "experiment.limits", message: "缺少 limits 对象" });
    }
    else {
        const limits = exp.limits;
        if (typeof limits.timeoutMs !== "number" || limits.timeoutMs <= 0) {
            issues.push({ level: "error", path: "experiment.limits.timeoutMs", message: "timeoutMs 必须是正数（毫秒）" });
        }
        if (typeof limits.memoryBytes !== "number" || limits.memoryBytes <= 0) {
            issues.push({ level: "error", path: "experiment.limits.memoryBytes", message: "memoryBytes 必须是正数（字节）" });
        }
        if (typeof limits.retries !== "number" || !Number.isInteger(limits.retries) || limits.retries < 0) {
            issues.push({ level: "error", path: "experiment.limits.retries", message: "retries 必须是非负整数" });
        }
    }
    if (!Array.isArray(exp.steps)) {
        issues.push({ level: "error", path: "experiment.steps", message: "steps 必须是数组" });
    }
    else {
        exp.steps.forEach((step, i) => {
            const spath = `experiment.steps[${i}]`;
            if (!isObject(step)) {
                issues.push({ level: "error", path: spath, message: "step 必须是对象" });
                return;
            }
            if (typeof step.id !== "string" || step.id.length === 0) {
                issues.push({ level: "error", path: `${spath}.id`, message: "id 必须是非空字符串" });
            }
            if (typeof step.action !== "string" || step.action.length === 0) {
                issues.push({ level: "error", path: `${spath}.action`, message: "action 必须是非空字符串" });
            }
            if ("delayMs" in step && typeof step.delayMs !== "number") {
                issues.push({ level: "error", path: `${spath}.delayMs`, message: "delayMs 必须是数字" });
            }
            if ("durationMs" in step && typeof step.durationMs !== "number") {
                issues.push({ level: "error", path: `${spath}.durationMs`, message: "durationMs 必须是数字" });
            }
            if ("tags" in step && !Array.isArray(step.tags)) {
                issues.push({ level: "error", path: `${spath}.tags`, message: "tags 必须是数组（允许空数组）" });
            }
            validateConditions(step, spath, issues);
        });
    }
    checkNoLegacyKeys(config, "", issues);
    return { ok: issues.every((issue) => issue.level !== "error"), issues };
}

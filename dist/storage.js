const KEY = "transcript-qc-builder:v1";
export function saveState(state) {
    try {
        localStorage.setItem(KEY, JSON.stringify(state));
    }
    catch {
        /* 存储不可用时静默忽略 */
    }
}
export function loadState() {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw)
            return null;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.files) || !Array.isArray(parsed.glossaries))
            return null;
        if (!Array.isArray(parsed.forbiddenTokens) || !Array.isArray(parsed.fixes))
            return null;
        return parsed;
    }
    catch {
        return null;
    }
}
export function clearState() {
    try {
        localStorage.removeItem(KEY);
    }
    catch {
        /* ignore */
    }
}

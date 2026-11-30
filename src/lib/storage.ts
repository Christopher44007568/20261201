import type { ProjectState } from './types';

const STORAGE_KEY = 'preface-merger:project:v1';

export function saveProject(state: ProjectState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 隐私模式或配额受限时静默降级，不影响当前会话编辑。
  }
}

export function loadProject(): ProjectState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ProjectState) : null;
  } catch {
    return null;
  }
}

export function clearProject(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 忽略不可用的存储环境。
  }
}

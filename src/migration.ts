import type { JsonObject, JsonValue, PlanOp } from "./types.js";

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parsePath(path: string): Array<string | number> {
  const segments: Array<string | number> = [];
  const re = /([^.[\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(path)) !== null) {
    if (match[2] !== undefined) segments.push(Number(match[2]));
    else segments.push(match[1]);
  }
  return segments;
}

export function getAt(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const seg of parsePath(path)) {
    if (node === null || node === undefined) return undefined;
    node = (node as Record<string | number, unknown>)[seg as string];
  }
  return node;
}

export function setAt(root: JsonObject, path: string, value: JsonValue): void {
  const segs = parsePath(path);
  let node: Record<string | number, unknown> = root;
  for (let i = 0; i < segs.length - 1; i++) {
    const seg = segs[i];
    if (node[seg] === undefined || node[seg] === null) {
      node[seg] = typeof segs[i + 1] === "number" ? [] : {};
    }
    node = node[seg] as Record<string | number, unknown>;
  }
  node[segs[segs.length - 1]] = value;
}

export function deleteAt(root: JsonObject, path: string): void {
  const segs = parsePath(path);
  let node: Record<string | number, unknown> = root;
  for (let i = 0; i < segs.length - 1; i++) {
    node = node[segs[i]] as Record<string | number, unknown>;
    if (node === undefined || node === null) return;
  }
  delete node[segs[segs.length - 1]];
}

const SECONDS_TO_MS = 1000;
const MB_TO_BYTES = 1024 * 1024;

export const NEW_DEFAULTS = {
  mode: "adaptive",
  retries: 2,
} as const;

export const LEGACY_DEFAULTS = {
  mode: "linear",
  retries: 0,
} as const;

let opCounter = 0;
function makeOp(
  kind: PlanOp["kind"],
  path: string,
  description: string,
  before: unknown,
  after: unknown,
): PlanOp {
  opCounter += 1;
  return { id: `op-${opCounter}`, kind, path, description, before, after, enabled: true };
}

export function buildPlan(legacy: unknown): PlanOp[] {
  opCounter = 0;
  const ops: PlanOp[] = [];
  if (!isObject(legacy) || !isObject(legacy.experiment)) {
    return ops;
  }
  const exp = legacy.experiment;

  if ("version" in exp) {
    ops.push(
      makeOp(
        "rename",
        "experiment.version",
        "字段废弃：version 由 schemaVersion 取代，版本号升级为 2",
        exp.version,
        2,
      ),
    );
  }
  if (typeof exp.timeout === "number") {
    ops.push(
      makeOp(
        "unit-convert",
        "experiment.timeout",
        "单位迁移：timeout（秒）→ limits.timeoutMs（毫秒），×1000",
        exp.timeout,
        exp.timeout * SECONDS_TO_MS,
      ),
    );
  }
  if (typeof exp.memory === "number") {
    ops.push(
      makeOp(
        "unit-convert",
        "experiment.memory",
        "单位迁移：memory（MB）→ limits.memoryBytes（字节），×1048576",
        exp.memory,
        exp.memory * MB_TO_BYTES,
      ),
    );
  }
  if (typeof exp.retries === "number") {
    ops.push(
      makeOp(
        "move",
        "experiment.retries",
        "结构迁移：retries 移入 limits.retries",
        exp.retries,
        exp.retries,
      ),
    );
  } else {
    ops.push(
      makeOp(
        "default-change",
        "experiment.retries",
        `默认值变化：retries 缺省值 ${LEGACY_DEFAULTS.retries} → ${NEW_DEFAULTS.retries}，写入 limits.retries`,
        LEGACY_DEFAULTS.retries,
        NEW_DEFAULTS.retries,
      ),
    );
  }
  if (typeof exp.strategy === "string") {
    ops.push(
      makeOp(
        "rename",
        "experiment.strategy",
        "字段废弃：strategy 更名为 mode",
        exp.strategy,
        exp.strategy,
      ),
    );
  } else if (!("mode" in exp)) {
    ops.push(
      makeOp(
        "default-change",
        "experiment.strategy",
        `默认值变化：mode 缺省值 "${LEGACY_DEFAULTS.mode}" → "${NEW_DEFAULTS.mode}"`,
        LEGACY_DEFAULTS.mode,
        NEW_DEFAULTS.mode,
      ),
    );
  }
  if ("debug" in exp) {
    ops.push(
      makeOp(
        "remove-deprecated",
        "experiment.debug",
        "字段废弃：debug 已在新版移除（由日志级别配置取代）",
        exp.debug,
        undefined,
      ),
    );
  }

  if (Array.isArray(exp.steps)) {
    exp.steps.forEach((step, index) => {
      if (!isObject(step)) return;
      const base = `experiment.steps[${index}]`;
      if (typeof step.delay === "number") {
        ops.push(
          makeOp(
            "rename",
            `${base}.delay`,
            "字段重命名：delay → delayMs（单位语义不变，毫秒）",
            step.delay,
            step.delay,
          ),
        );
      }
      if (typeof step.duration === "number") {
        ops.push(
          makeOp(
            "unit-convert",
            `${base}.duration`,
            "单位迁移：duration（秒）→ durationMs（毫秒），×1000",
            step.duration,
            step.duration * SECONDS_TO_MS,
          ),
        );
      }
    });
  }
  return ops;
}

export function applyPlan(legacy: unknown, ops: PlanOp[]): JsonObject {
  const next = JSON.parse(JSON.stringify(legacy)) as JsonObject;
  const exp = next.experiment as JsonObject;

  for (const op of ops) {
    if (!op.enabled) continue;
    switch (op.kind) {
      case "rename": {
        if (op.path === "experiment.version") {
          deleteAt(next, "experiment.version");
          setAt(next, "experiment.schemaVersion", 2);
        } else if (op.path === "experiment.strategy") {
          deleteAt(next, "experiment.strategy");
          setAt(next, "experiment.mode", op.after as JsonValue);
        } else if (op.path.endsWith(".delay")) {
          deleteAt(next, op.path);
          setAt(next, op.path.replace(/\.delay$/, ".delayMs"), op.after as JsonValue);
        }
        break;
      }
      case "unit-convert": {
        if (op.path === "experiment.timeout") {
          deleteAt(next, "experiment.timeout");
          setAt(next, "experiment.limits.timeoutMs", op.after as JsonValue);
        } else if (op.path === "experiment.memory") {
          deleteAt(next, "experiment.memory");
          setAt(next, "experiment.limits.memoryBytes", op.after as JsonValue);
        } else if (op.path.endsWith(".duration")) {
          deleteAt(next, op.path);
          setAt(next, op.path.replace(/\.duration$/, ".durationMs"), op.after as JsonValue);
        }
        break;
      }
      case "move": {
        deleteAt(next, "experiment.retries");
        setAt(next, "experiment.limits.retries", op.after as JsonValue);
        break;
      }
      case "default-change": {
        if (op.path === "experiment.retries") {
          setAt(next, "experiment.limits.retries", op.after as JsonValue);
        } else if (op.path === "experiment.strategy") {
          setAt(next, "experiment.mode", op.after as JsonValue);
        }
        break;
      }
      case "remove-deprecated": {
        deleteAt(next, op.path);
        break;
      }
    }
  }

  if (!("schemaVersion" in exp)) {
    const versionOpApplied = ops.some(
      (op) => op.enabled && op.kind === "rename" && op.path === "experiment.version",
    );
    if (versionOpApplied || !("version" in exp)) {
      exp.schemaVersion = 2;
    }
  }
  return next;
}

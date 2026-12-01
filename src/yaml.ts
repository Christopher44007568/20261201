// @ts-ignore: vendored ESM build of js-yaml, typed via src/js-yaml.d.ts
import { load, dump } from "../vendor/js-yaml.mjs";

export function parseConfig(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return JSON.parse(trimmed);
  }
  return load(trimmed);
}

export function dumpConfig(value: unknown): string {
  return dump(value, { noRefs: true, lineWidth: 120, sortKeys: false });
}

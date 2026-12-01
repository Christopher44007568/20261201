declare module "*js-yaml.mjs" {
  export function load(input: string): unknown;
  export function dump(input: unknown, options?: Record<string, unknown>): string;
}

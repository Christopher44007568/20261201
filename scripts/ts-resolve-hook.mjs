import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Resolve "./foo.js" specifiers to "./foo.ts" when only the TypeScript
 * source exists. Mirrors the extension mapping tsc performs at build time.
 */
export async function resolve(specifier, context, nextResolve) {
  if (specifier.endsWith('.js') && (specifier.startsWith('./') || specifier.startsWith('../'))) {
    try {
      return await nextResolve(specifier, context);
    } catch (error) {
      const tsSpecifier = specifier.slice(0, -3) + '.ts';
      const resolvedTs = new URL(tsSpecifier, context.parentURL);
      if (existsSync(fileURLToPath(resolvedTs))) {
        return nextResolve(tsSpecifier, context);
      }
      throw error;
    }
  }
  return nextResolve(specifier, context);
}

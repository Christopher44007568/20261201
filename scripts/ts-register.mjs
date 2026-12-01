/**
 * Test-only module hook: lets Node's type stripping import TypeScript
 * sources that use standard ".js" ESM specifiers (as emitted by tsc and
 * loaded directly by the browser). Not part of the shipped application.
 */
import { register } from 'node:module';

register(new URL('./ts-resolve-hook.mjs', import.meta.url));

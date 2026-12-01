import { describe, expect, it } from 'vitest';
import {
  buildPathTree,
  childPointer,
  flattenTree
} from '../src/lib/json-tree';
import { applyTrimRules } from '../src/lib/trim';
import { parseJsonText } from '../src/lib/source';
import { sha256 } from '../src/lib/hash';
import { SAMPLE_SPECS } from '../src/lib/samples';
import type { JsonValue } from '../src/lib/types';

describe('path rules', () => {
  it('masks and drops fields without touching the source object', () => {
    const source = {
      customer: { name: '林岚', email: 'lin@example.local', phone: '13800000000' },
      orders: [
        { id: 'A', total: 10, secret: 'a' },
        { id: 'B', total: 20, secret: 'b' }
      ]
    } satisfies JsonValue;
    const before = JSON.stringify(source);
    const result = applyTrimRules(source, {
      '/customer/email': 'mask',
      '/orders/*/secret': 'drop'
    });

    expect(JSON.stringify(source)).toBe(before);
    expect(result.value).toEqual({
      customer: { name: '林岚', email: '••••••', phone: '13800000000' },
      orders: [
        { id: 'A', total: 10 },
        { id: 'B', total: 20 }
      ]
    });
    expect(result.maskedFields).toBe(1);
    expect(result.droppedFields).toBe(2);
    expect(result.arrays.sourceArrays).toBe(1);
    expect(result.arrays.outputArrays).toBe(1);
    expect(result.arrays.changes).toHaveLength(0);
  });

  it('keeps only child overrides inside dropped parent containers', () => {
    const source = {
      rows: [
        { keep: true, value: 1 },
        { keep: false, value: 2 },
        { keep: true, value: 3 }
      ]
    } satisfies JsonValue;
    const rules = { '/rows/*': 'drop' as const, '/rows/*/keep': 'keep' as const };
    const result = applyTrimRules(source, rules);
    expect(result.droppedFields).toBe(3);
    expect(result.value).toEqual({ rows: [{ keep: true }, { keep: false }, { keep: true }] });
    expect(result.arrays.changes).toHaveLength(0);
  });

  it('reports array length changes when wildcard items are dropped', () => {
    const source = {
      rows: [1, 2, 3, 4]
    } satisfies JsonValue;
    const result = applyTrimRules(source, { '/rows/*': 'drop' });
    expect(result.value).toEqual({ rows: [] });
    expect(result.arrays.changes[0]).toMatchObject({ before: 4, after: 0, removedItems: 4 });
  });
});

describe('tree safety', () => {
  it('builds aggregated array paths and keeps references atomic', () => {
    const source = {
      users: [
        { id: 1, email: 'a@example.local' },
        { id: 2, email: 'b@example.local' }
      ],
      next: { $ref: '#/users/0' }
    } satisfies JsonValue;
    const tree = buildPathTree(source);
    expect(tree.index.some((node) => node.pointer === '/users/*/email')).toBe(true);
    expect(tree.references).toHaveLength(1);
    expect(tree.references[0].status).toBe('resolved');
  });

  it('detects direct reference cycles and terminates on real object cycles', () => {
    const sample = SAMPLE_SPECS.find((item) => item.id === 'references')!;
    const parsed = JSON.parse(sample.build()) as JsonValue;
    const tree = buildPathTree(parsed);
    expect(tree.references.some((ref) => ref.status === 'cycle')).toBe(true);
    expect(tree.references.some((ref) => ref.status === 'dangling')).toBe(true);

    const cyclic: Record<string, unknown> = { name: 'root' };
    cyclic.self = cyclic;
    const cyclicTree = buildPathTree(cyclic as JsonValue);
    expect(cyclicTree.references.some((ref) => ref.status === 'cycle')).toBe(true);
    const trimmed = applyTrimRules(cyclic as JsonValue, {});
    expect(JSON.stringify(trimmed.value)).toContain('$ref');
  });

  it('handles 1,200 levels and finds the deepest field', () => {
    const sample = SAMPLE_SPECS.find((item) => item.id === 'deep')!;
    const text = sample.build();
    const source = parseJsonText(text);
    const tree = buildPathTree(source);
    expect(tree.truncated).toBe(false);
    expect(tree.maxDepth).toBeGreaterThan(1_190);
    const visible = flattenTree(tree.root, new Set(), 'deepLeaf');
    expect(visible.some((node) => node.label === 'deepLeaf')).toBe(true);
    const result = applyTrimRules(source, {
      [childPointer('/root/child', 'child')]: 'keep'
    });
    expect(result.outputBytes).toBeGreaterThan(0);
  });
});

describe('source integrity', () => {
  it('produces a stable SHA-256 for unchanged bytes', async () => {
    const bytes = new TextEncoder().encode('{"a":1}');
    const first = await sha256(bytes);
    const second = await sha256(bytes);
    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });
});

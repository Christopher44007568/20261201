import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  contextMatches,
  createRule,
  findRawMatches,
  orderRules,
  sanitizeFlags,
  splitKeywords,
  validateRule,
} from '../src/core/rules.ts';

test('splitKeywords trims and drops empty entries', () => {
  assert.deepEqual(splitKeywords('alpha, beta\n\ngamma,'), [
    'alpha',
    'beta',
    'gamma',
  ]);
});

test('keyword matching finds every overlapping-free occurrence', () => {
  const rule = createRule({ type: 'keyword', pattern: 'ab, abab' });
  const matches = findRawMatches(rule, 'abab ab');
  assert.equal(matches.length, 4);
  assert.deepEqual(
    matches
      .map((match) => [match.start, match.end])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    [
      [0, 2],
      [0, 4],
      [2, 4],
      [5, 7],
    ],
  );
});

test('regex matching iterates global matches and handles zero-width', () => {
  const rule = createRule({ type: 'regex', pattern: 'a?', flags: 'i' });
  const matches = findRawMatches(rule, 'Aa');
  assert.ok(matches.length >= 2);
  assert.equal(matches[0].match.toLowerCase(), 'a');
});

test('sanitizeFlags removes global flag and duplicates', () => {
  assert.equal(sanitizeFlags('ggiimx'), 'im');
});

test('validation rejects empty labels, patterns and bad regex', () => {
  assert.equal(validateRule(createRule({ label: ' ', pattern: 'x' })).ok, false);
  assert.equal(validateRule(createRule({ label: 'L', pattern: ' ' })).ok, false);
  const badRegex = validateRule(
    createRule({ label: 'L', type: 'regex', pattern: '(' }),
  );
  assert.equal(badRegex.ok, false);
  assert.match(badRegex.errors[0], /正则/);
});

test('orderRules is deterministic across insertion orders', () => {
  const base = [
    createRule({ id: 'r1', priority: 1, createdAt: 2 }),
    createRule({ id: 'r2', priority: 5, createdAt: 1 }),
    createRule({ id: 'r3', priority: 5, createdAt: 1 }),
    createRule({ id: 'r4', priority: 0, createdAt: 0, enabled: false }),
  ];
  const first = orderRules(base).map((rule) => rule.id);
  const second = orderRules([...base].reverse()).map((rule) => rule.id);
  assert.deepEqual(first, second);
  assert.deepEqual(first, ['r2', 'r3', 'r1']);
});

test('context constraints inspect bounded before/after windows', () => {
  const text = 'ERROR disk full at sector 9';
  assert.equal(
    contextMatches({ scope: 'before', text: 'ERROR', window: 6 }, text, 6, 10),
    true,
  );
  assert.equal(
    contextMatches({ scope: 'before', text: 'ERROR', window: 3 }, text, 6, 10),
    false,
  );
  assert.equal(
    contextMatches({ scope: 'after', text: 'sector', window: 12 }, text, 11, 15),
    true,
  );
});

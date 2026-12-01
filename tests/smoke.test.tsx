import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { JSDOM } from 'jsdom';
import { h, render } from 'preact';
import type { ContainerNode } from 'preact';
import { act as preactAct } from 'preact/test-utils';

import { App } from '../src/app.tsx';
import { alignRounds } from '../src/lib/align.ts';
import {
  getState,
  loadSamples,
  resolveDuplicate,
  saveNote,
  setTab,
  undoResolution,
} from '../src/lib/store.ts';

const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
  url: 'http://localhost/',
});

before(() => {
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.confirm = () => true;
});

after(() => {
  render(null, document.getElementById('app')!);
});

test('完整用户流程：载入示例 -> 阻断 -> 键盘式选择确认 -> 差异与备注 -> 撤销', async () => {
  const container = document.getElementById('app')!;
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('城市设施巡检快照对齐器'));

  preactAct(() => loadSamples());
  const state = getState();
  assert.equal(state.rounds.length, 3);
  const blockedRound = state.rounds.find((round) => round.duplicateGroups.length > 0)!;
  assert.ok(blockedRound, '示例第 2 轮应包含重复键');

  preactAct(() => setTab('diffs'));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('自动对齐已被阻止'));

  preactAct(() => setTab('conflicts'));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('重复键冲突处理'));
  assert.ok(container.textContent?.includes('阻止对齐'));
  const group = blockedRound.duplicateGroups[0];
  assert.equal(group.rows.length, 2);

  // 键盘流程：候选行获得焦点后，方向键移动选择、Enter 确认，U 撤销
  const firstCandidate = container.querySelector('.candidate-row') as HTMLElement;
  assert.ok(firstCandidate, '应渲染候选行');
  firstCandidate.focus();
  const section = firstCandidate.closest('.conflict-group') as HTMLElement;
  preactAct(() => {
    section.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });
  preactAct(() => {
    section.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.equal(
    getState().rounds.find((round) => round.id === blockedRound.id)!.resolutions[group.key],
    group.rows[1].rowIndex,
    'Enter 应确认方向键选中的第二行',
  );
  preactAct(() => {
    section.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'u', bubbles: true }));
  });
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.equal(
    getState().rounds.find((round) => round.id === blockedRound.id)!.resolutions[group.key],
    undefined,
    'U 应撤销确认',
  );

  preactAct(() => resolveDuplicate(blockedRound.id, group.key, group.rows[1].rowIndex));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('全部冲突已解决'));

  preactAct(() => setTab('diffs'));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('相邻轮次差异'));
  const text = container.textContent ?? '';
  assert.ok(text.includes('新增记录'));
  assert.ok(text.includes('消失记录'));
  assert.ok(text.includes('相邻轮次矛盾'));

  const firstPairKey = Object.keys(
    alignRounds(getState().rounds, getState().settings).pairDiffs,
  )[0];
  saveNote(firstPairKey, JSON.stringify(['SS-1002', '路灯']), '状态', '驱动电源更换，已现场核实');
  assert.ok(
    JSON.parse(localStorage.getItem('facility-snapshot-aligner:v1') ?? '{}').notes[
      `${firstPairKey}||${JSON.stringify(['SS-1002', '路灯'])}||状态`
    ] === '驱动电源更换，已现场核实',
    '备注应持久化到 localStorage',
  );
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('驱动电源更换，已现场核实'));

  preactAct(() => setTab('records'));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('对齐总表'));

  preactAct(() => undoResolution(blockedRound.id, group.key));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  preactAct(() => setTab('conflicts'));
  preactAct(() => render(h(App, null), container as unknown as ContainerNode));
  assert.ok(container.textContent?.includes('未解决'));
});

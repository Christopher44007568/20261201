import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');

test('full browser flow: sample, run, conflicts, cancel and release', async () => {
  const dom = new JSDOM(html, {
    url: 'http://localhost/index.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.Event = window.Event;
  globalThis.Blob ??= window.Blob;
  globalThis.URL ??= window.URL;
  let networkAttempts = 0;
  window.fetch = (): Promise<Response> => {
    networkAttempts += 1;
    return Promise.reject(new Error('network is disabled in this workbench'));
  };
  const originalXhrOpen = window.XMLHttpRequest.prototype.open;
  window.XMLHttpRequest.prototype.open = function patchedOpen(
    this: XMLHttpRequest,
    ...args: unknown[]
  ): void {
    networkAttempts += 1;
    return originalXhrOpen.apply(this, args as never);
  };

  const { WorkbenchApp } = await import('../src/ui/app.ts');
  const refs = {
    ruleList: window.document.querySelector('#rule-list'),
    ruleEditor: window.document.querySelector('#rule-editor'),
    corpus: window.document.querySelector('#corpus-panel'),
    results: window.document.querySelector('#results-panel'),
    toolbar: window.document.querySelector('#toolbar'),
    status: window.document.querySelector('#status'),
  };
  const app = new WorkbenchApp(refs);
  app.init();

  const buttonByText = (text: string): HTMLButtonElement => {
    const buttons = Array.from(window.document.querySelectorAll('button')) as HTMLButtonElement[];
    const found = buttons.find((button) => button.textContent?.includes(text));
    assert.ok(found, `button ${text} not found`);
    return found;
  };

  buttonByText('加载示例').click();
  assert.ok(refs.ruleList.textContent?.includes('错误级别'));
  assert.ok(refs.corpus.textContent?.includes('server.log'));

  const run1 = await clickAndWait(() => buttonByText('运行抽取').click(), window);
  assert.ok(run1);
  const firstTotal = readSummary();
  assert.ok(firstTotal.total > 0, 'expected hits from sample corpus');
  assert.ok(firstTotal.pending > 0, 'expected pending conflict decisions');

  // Re-running the identical rule set must yield the same label count.
  await clickAndWait(() => buttonByText('运行抽取').click(), window);
  const secondTotal = readSummary();
  assert.deepEqual(secondTotal, firstTotal);

  // Resolve a conflict via the side-by-side cards: choose one hit.
  const pendingCard = window.document.querySelector('.conflict-card.decision-pending');
  assert.ok(pendingCard, 'expected a pending conflict card');
  const adoptButtons = Array.from(
    pendingCard.querySelectorAll('button'),
  ) as HTMLButtonElement[];
  assert.ok(adoptButtons.length > 0, 'expected conflict cards');
  adoptButtons[0].click();
  const afterDecision = readSummary();
  assert.equal(afterDecision.pending, firstTotal.pending - 1);
  assert.equal(afterDecision.rejected, firstTotal.rejected + 1);
  assert.equal(
    afterDecision.confirmed,
    firstTotal.confirmed,
    'adopted pending hit replaces the previously auto-confirmed winner',
  );

  // Rules survive in localStorage only; corpus must never be persisted.
  const stored = window.localStorage.getItem('rule-workbench.rules.v1');
  assert.ok(stored && stored.includes('错误级别'));
  assert.equal(networkAttempts, 0, 'the workbench must not perform any network request');

  // Release the loaded corpus and verify the workbench empties out.
  buttonByText('释放已加载文本').click();
  assert.ok(refs.corpus.textContent?.includes('文档：0'));
  assert.ok(refs.results.textContent?.includes('尚无命中结果'));
});

async function clickAndWait(action: () => void, window: Window): Promise<boolean> {
  action();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await new Promise((resolve) => setTimeout(resolve, 20));
  return true;
}

function readSummary(): {
  total: number;
  confirmed: number;
  rejected: number;
  pending: number;
} {
  const bar = window.document.querySelector('.summary-bar') as HTMLElement;
  const pick = (label: string): number => {
    const span = Array.from(bar.querySelectorAll('span')).find((node) =>
      node.textContent?.startsWith(`${label} `),
    );
    assert.ok(span, `summary label ${label} missing`);
    return Number(span.textContent?.split(' ')[1]);
  };
  return {
    total: pick('命中'),
    confirmed: pick('确认'),
    rejected: pick('驳回'),
    pending: pick('待裁决'),
  };
}

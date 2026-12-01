// @vitest-environment jsdom

import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';

let app: ReturnType<typeof mount> | undefined;

function findButton(label: string): HTMLButtonElement {
  const button = Array.from(document.querySelectorAll('button')).find(
    (candidate) =>
      candidate.getAttribute('aria-label') === label ||
      candidate.textContent?.trim() === label
  );
  if (!button) {
    const labels = Array.from(document.querySelectorAll('button'))
      .map((candidate) => candidate.getAttribute('aria-label') ?? candidate.textContent?.trim())
      .filter(Boolean);
    throw new Error(`Button not found: ${label}\n${labels.join(' | ')}`);
  }
  return button;
}

describe('browser interactions', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    HTMLElement.prototype.scrollTo = function scrollTo(
      options?: ScrollToOptions | number,
      y?: number
    ): void {
      if (typeof options === 'object' && options?.top !== undefined) {
        this.scrollTop = options.top;
      } else if (typeof options === 'number') {
        this.scrollTop = y ?? 0;
      }
    };
    document.body.innerHTML = '';
    app = mount(App, { target: document.body });
  });

  afterEach(() => {
    if (app) unmount(app);
    app = undefined;
    document.body.innerHTML = '';
  });

  it('edits incrementally and restores the original text with undo', async () => {
    const textarea = document.querySelector<HTMLTextAreaElement>('textarea');
    expect(textarea).not.toBeNull();
    const original = textarea!.value;
    textarea!.value = original.replace(
      '这是一份用于演示长文档目录',
      '这是一份经过编辑并用于演示长文档目录'
    );
    textarea!.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();

    expect(document.body.textContent).toContain('经过编辑并用于演示');
    expect(document.body.textContent).toMatch(/\d+ 节哈希复用/);

    findButton('撤销').click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await tick();
    expect(textarea!.value).toBe(original);
  });

  it('previews and commits chapter reordering in one action', async () => {
    const textarea = document.querySelector<HTMLTextAreaElement>('textarea');
    const previewScroll = document.querySelector<HTMLElement>('.preview-scroll');
    const tocScroll = document.querySelector<HTMLElement>('[data-scroll-region="toc"]');
    expect(textarea).not.toBeNull();
    expect(previewScroll).not.toBeNull();
    expect(tocScroll).not.toBeNull();
    const original = textarea!.value;
    textarea!.scrollTop = 123;
    previewScroll!.scrollTop = 456;
    tocScroll!.scrollTop = 78;

    findButton('下移章节：项目手册').click();
    await tick();
    expect(document.body.textContent).toContain('顺序草稿尚未提交');

    findButton('预览全部变化').click();
    await tick();
    expect(document.body.textContent).toContain('章节重排预览');
    expect(document.body.textContent).toContain('一次性提交全部变化');

    findButton('一次性提交全部变化').click();
    await new Promise((resolve) => setTimeout(resolve, 60));
    await tick();
    expect(textarea!.value.startsWith('# 快速开始')).toBe(true);

    findButton('撤销').click();
    await new Promise((resolve) => setTimeout(resolve, 60));
    await tick();
    expect(textarea!.value).toBe(original);
    expect(textarea!.scrollTop).toBe(123);
    expect(previewScroll!.scrollTop).toBe(456);
    expect(tocScroll!.scrollTop).toBe(78);
  });
});

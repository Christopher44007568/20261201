// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import App from './App.svelte';
import { mergerStore } from './lib/store';

describe('App 组件冒烟', () => {
  it('挂载后渲染三栏、差异表与导出按钮', () => {
    mergerStore.loadSample();
    const target = document.createElement('div');
    document.body.appendChild(target);
    const app = new App({ target });

    expect(target.querySelectorAll('.version-card').length).toBe(3);
    expect(target.textContent).toContain('多版序言合并器');

    const buttons = Array.from(target.querySelectorAll('button')) as HTMLButtonElement[];
    const exportButton = buttons.find((button) => button.textContent?.includes('导出'));
    expect(exportButton).toBeDefined();
    exportButton?.click();

    return Promise.resolve().then(() => {
      expect(target.textContent).toContain('合并稿（Markdown）');
      expect(target.textContent).toContain('注记清单（Markdown）');
      app.$destroy();
    });
  });
});

import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import App from './App.svelte';

describe('application shell', () => {
  it('renders the local editor, generated anchors and outline', () => {
    const { body } = render(App);

    expect(body).toContain('锚点工坊');
    expect(body).toContain('Markdown 原文');
    expect(body).toContain('100% 浏览器本地');
    expect(body).toContain('id="项目手册"');
    expect(body).toContain('目录项 1：项目手册');
    expect(body).toContain('data-scroll-region="toc"');
  });
});

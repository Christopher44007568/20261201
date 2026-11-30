<script setup lang="ts">
import { computed } from 'vue'
import { Marked } from 'marked'
import type { MergeResult } from '../lib/types'

const props = defineProps<{ merged: MergeResult }>()

const html = computed(() => {
  let headingIndex = 0
  const marked = new Marked({
    renderer: {
      heading(text: string, level: number) {
        if (level <= 3) {
          headingIndex++
          return `<h${level} id="sec-${headingIndex}">${text}</h${level}>`
        }
        return `<h${level}>${text}</h${level}>`
      },
    },
  })
  return marked.parse(props.merged.markdown) as string
})
</script>

<template>
  <div class="preview">
    <div class="stats">
      总字数 <strong>{{ merged.totalWords }}</strong> · 目录条目
      <strong>{{ merged.toc.length }}</strong> · 脚注 <strong>{{ merged.footnoteCount }}</strong> 条
    </div>
    <div v-if="merged.toc.length" class="toc">
      <h4>目录</h4>
      <a
        v-for="entry in merged.toc"
        :key="entry.anchor"
        :href="`#${entry.anchor}`"
        :class="`toc-level-${entry.level}`"
        >{{ entry.text }}</a
      >
    </div>
    <article class="markdown-body" v-html="html"></article>
  </div>
</template>

<style scoped>
.stats {
  font-size: 13px;
  color: var(--muted);
  border-bottom: 1px solid var(--border);
  padding-bottom: 8px;
  margin-bottom: 10px;
}
.stats strong {
  color: var(--primary);
}
.toc {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 14px;
  margin-bottom: 14px;
  background: #fafbfc;
}
.toc h4 {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--muted);
}
.toc a {
  display: block;
  color: var(--text);
  text-decoration: none;
  font-size: 13px;
  padding: 2px 0;
}
.toc a:hover {
  color: var(--primary);
}
.toc-level-2 {
  padding-left: 16px;
}
.toc-level-3 {
  padding-left: 32px;
}
.markdown-body {
  font-size: 14px;
  line-height: 1.8;
}
.markdown-body :deep(h1) {
  font-size: 20px;
  border-bottom: 1px solid var(--border);
  padding-bottom: 6px;
}
.markdown-body :deep(h2) {
  font-size: 17px;
}
.markdown-body :deep(h3) {
  font-size: 15px;
}
.markdown-body :deep(blockquote) {
  margin: 0;
  padding-left: 12px;
  border-left: 3px solid var(--border);
  color: var(--muted);
}
.markdown-body :deep(code) {
  background: #f0f1f3;
  border-radius: 4px;
  padding: 1px 5px;
  font-size: 13px;
}
</style>

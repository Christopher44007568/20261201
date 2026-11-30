<script setup lang="ts">
import { computed } from 'vue'
import type { CheckReport, Issue } from '../lib/types'

const props = defineProps<{ report: CheckReport }>()

interface Section {
  key: keyof CheckReport
  title: string
}

const sections: Section[] = [
  { key: 'missingSlots', title: '章节缺失' },
  { key: 'duplicateChapters', title: '章节重复' },
  { key: 'unusedTemplateItems', title: '模板未使用项' },
  { key: 'unmatchedChapters', title: '未匹配章节' },
  { key: 'headingIssues', title: '标题级别' },
  { key: 'wordCountIssues', title: '字数上限' },
  { key: 'attachmentIssues', title: '附件清单' },
  { key: 'footnoteIssues', title: '脚注' },
  { key: 'templateWarnings', title: '模板警告' },
]

const visible = computed(() =>
  sections
    .map((s) => ({ ...s, issues: props.report[s.key] }))
    .filter((s) => s.issues.length > 0),
)

const errorCount = computed(
  () =>
    visible.value.reduce(
      (sum, s) => sum + s.issues.filter((i: Issue) => i.level === 'error').length,
      0,
    ),
)

const icon = { error: '✕', warning: '⚠', info: '✓' }
</script>

<template>
  <div>
    <p v-if="visible.length === 0" class="all-ok">✓ 所有检查通过</p>
    <p v-else-if="errorCount === 0" class="all-ok">✓ 无阻断性问题（{{ visible.length }} 类提示）</p>
    <p v-else class="has-error">✕ 存在 {{ errorCount }} 个需要处理的问题</p>
    <div v-for="section in visible" :key="section.key" class="report-section">
      <h3>{{ section.title }}（{{ section.issues.length }}）</h3>
      <ul>
        <li v-for="(issue, i) in section.issues" :key="i" :class="issue.level">
          <span class="icon">{{ icon[issue.level] }}</span>{{ issue.message }}
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.all-ok {
  color: var(--info);
  font-weight: 600;
}
.has-error {
  color: var(--error);
  font-weight: 600;
}
.report-section {
  margin-bottom: 12px;
}
.report-section h3 {
  font-size: 13px;
  margin: 0 0 6px;
  color: var(--text);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  font-size: 13px;
  padding: 3px 0;
  display: flex;
  gap: 6px;
  line-height: 1.5;
}
.icon {
  flex-shrink: 0;
}
li.error {
  color: var(--error);
}
li.warning {
  color: var(--warning);
}
li.info {
  color: var(--info);
}
</style>

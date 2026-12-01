<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../composables/useLibrary'
import { formatAuthors } from '../lib/authors'

const { state, mergeGroup } = useLibrary()

const groups = computed(() =>
  state.mergeGroups.map((group) => ({
    ...group,
    entries: state.entries.filter((entry) => group.entryIds.includes(entry.id))
  }))
)
</script>

<template>
  <div class="card">
    <h2>重复文献合并（{{ groups.length }} 组）</h2>
    <p class="muted">
      同一文献（DOI 相同，或首位作者 + 年份 + 标题相同）只归并为一个核对组，不再重复报错。合并后保留信息最完整的一条，并同步正文引用键。
    </p>
    <div v-if="groups.length === 0" class="empty-state">未检测到重复文献</div>
    <div v-for="group in groups" :key="group.id" class="duplicate-card">
      <div class="toolbar">
        <strong>{{ group.id }}</strong>
        <span class="pill warning">{{ group.entries.length }} 条重复</span>
        <span class="muted small mono">{{ group.fingerprint }}</span>
        <div class="spacer"></div>
        <button class="primary" @click="mergeGroup(group.id, group.primaryId)">一键合并（保留首条）</button>
      </div>
      <table class="data" style="margin-top: 10px">
        <thead>
          <tr>
            <th style="width: 40px"></th>
            <th style="width: 160px">引用键</th>
            <th>作者 / 标题</th>
            <th style="width: 110px">年份</th>
            <th style="width: 120px">来源</th>
            <th style="width: 120px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in group.entries" :key="entry.id">
            <td>
              <span v-if="entry.id === group.primaryId" class="pill info">主记录</span>
            </td>
            <td><code>{{ entry.key }}</code></td>
            <td>
              <strong>{{ entry.title }}</strong>
              <div class="muted small">{{ formatAuthors(entry.authors) }}</div>
            </td>
            <td>{{ entry.year || '—' }}</td>
            <td class="small">{{ entry.sourceFormat }}</td>
            <td>
              <button
                v-if="entry.id !== group.primaryId"
                @click="mergeGroup(group.id, entry.id)"
              >
                保留此条
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

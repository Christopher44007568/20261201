<script setup lang="ts">
import { useStore } from '../store';

const store = useStore();
const conflicts = store.conflicts;

const kindText: Record<string, string> = {
  'ambiguous-target': '歧义',
  'shared-source': '来源共享',
  'alias-cycle': '别名循环',
  'unit-mismatch': '单位不一致',
};
</script>

<template>
  <div class="panel">
    <h2>
      冲突清单({{ conflicts.filter((c) => !c.resolved).length }} 待处理 /
      {{ conflicts.length }} 总计)
    </h2>
    <div v-if="!conflicts.length" class="muted">无冲突。</div>
    <div v-for="c in conflicts" :key="c.id" class="conflict" :class="{ resolved: c.resolved }">
      <span class="tag" :class="c.resolved ? 'auto' : 'ambiguous'">
        {{ kindText[c.kind] ?? c.kind }}
      </span>
      <span style="margin-left: 8px">{{ c.message }}</span>
      <button
        v-if="!c.resolved && c.kind !== 'alias-cycle'"
        style="margin-left: 8px"
        @click="store.resolveConflict(c.id)"
      >
        标记已处理
      </button>
    </div>
  </div>
</template>

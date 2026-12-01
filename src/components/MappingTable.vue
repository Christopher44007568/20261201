<script setup lang="ts">
import { useStore } from '../store';
import TransformChainEditor from './TransformChainEditor.vue';

const store = useStore();
const mappings = store.mappings;
const headers = store.headers;

function headerLabel(id: string): string {
  const h = headers.value.find((x) => x.id === id);
  return h ? `${h.id}: ${h.path.join(' / ')}` : id;
}

function onPick(targetId: string, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  store.decide(targetId, value ? [value] : []);
}

function toggleSource(targetId: string, headerId: string, current: string[]) {
  const next = current.includes(headerId)
    ? current.filter((s) => s !== headerId)
    : [...current, headerId];
  store.decide(targetId, next);
}

const statusText: Record<string, string> = {
  auto: '自动',
  manual: '人工确认',
  ambiguous: '歧义待决',
  unmapped: '未映射',
};
</script>

<template>
  <div class="panel">
    <h2>字段映射(候选可解释,转换链可配置)</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 16%">目标字段</th>
          <th style="width: 8%">状态</th>
          <th style="width: 26%">来源与候选</th>
          <th style="width: 26%">转换链</th>
          <th style="width: 12%">转换结果</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ target, mapping } in mappings" :key="target.id">
          <td>
            <strong>{{ target.name }}</strong>
            <span v-if="target.required" style="color: var(--err)"> *</span>
            <div class="muted">
              {{ target.type }}<span v-if="target.unit"> · {{ target.unit }}</span>
              <span v-if="target.composite"> · 复合字段</span>
            </div>
            <div class="muted">别名: {{ target.aliases.join('、') || '无' }}</div>
          </td>
          <td><span class="tag" :class="mapping.status">{{ statusText[mapping.status] }}</span></td>
          <td>
            <template v-if="target.composite">
              <div v-for="c in mapping.candidates" :key="c.headerId">
                <label>
                  <input
                    type="checkbox"
                    :checked="mapping.sources.includes(c.headerId)"
                    @change="toggleSource(target.id, c.headerId, mapping.sources)"
                  />
                  {{ headerLabel(c.headerId) }} ({{ c.score.toFixed(2) }})
                </label>
              </div>
              <div v-if="!mapping.candidates.length" class="muted">无候选</div>
            </template>
            <template v-else>
              <select
                :value="mapping.status === 'manual' ? mapping.sources[0] : ''"
                style="width: 100%"
                @change="onPick(target.id, $event)"
              >
                <option value="">
                  {{ mapping.sources.length ? `当前: ${headerLabel(mapping.sources[0])}` : '选择来源…' }}
                </option>
                <option v-for="c in mapping.candidates" :key="c.headerId" :value="c.headerId">
                  {{ headerLabel(c.headerId) }} ({{ c.score.toFixed(2) }})
                </option>
              </select>
            </template>
            <details v-if="mapping.candidates.length" style="margin-top: 4px">
              <summary class="muted">匹配理由(可解释)</summary>
              <ul class="reasons">
                <li v-for="c in mapping.candidates" :key="c.headerId">
                  <strong>{{ headerLabel(c.headerId) }}</strong> — {{ c.score.toFixed(2) }}
                  <ul class="reasons">
                    <li v-for="(r, i) in c.reasons" :key="i">{{ r }}</li>
                  </ul>
                </li>
              </ul>
            </details>
          </td>
          <td>
            <TransformChainEditor :target-id="target.id" :transforms="mapping.transforms" />
          </td>
          <td>
            <code v-if="mapping.preview !== undefined">{{ mapping.preview }}</code>
            <span v-else class="muted">—</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

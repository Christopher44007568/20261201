<script setup lang="ts">
import { computed, ref } from 'vue';
import { useStore } from '../store';

const store = useStore();
const selectedId = ref('');
const pathText = ref('');
const sampleText = ref('');

const headers = store.headers;
const affected = computed(() => store.lastAffected.value);

function pick() {
  const h = headers.value.find((x) => x.id === selectedId.value);
  if (!h) return;
  pathText.value = h.path.join(' / ');
  sampleText.value = h.sample ?? '';
}

function apply() {
  if (!selectedId.value) return;
  const path = pathText.value
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  store.editHeader(selectedId.value, path, sampleText.value);
}
</script>

<template>
  <div class="panel">
    <h2>上游字段编辑(增量重算)</h2>
    <div class="row">
      <div class="col">
        <select v-model="selectedId" style="width: 100%" @change="pick">
          <option value="" disabled>选择要修改的表头字段</option>
          <option v-for="h in headers" :key="h.id" :value="h.id">
            {{ h.id }}: {{ h.path.join(' / ') }}
          </option>
        </select>
      </div>
      <div class="col">
        <input v-model="pathText" type="text" placeholder="多层路径,用 / 分隔" style="width: 100%" />
      </div>
      <div class="col">
        <input v-model="sampleText" type="text" placeholder="样例值" style="width: 100%" />
      </div>
      <div>
        <button class="primary" :disabled="!selectedId" @click="apply">应用修改</button>
      </div>
    </div>
    <p v-if="affected.length" class="muted">
      本次仅重算了 {{ affected.length }} 个受影响映射:
      <strong>{{ affected.join(', ') }}</strong>
    </p>
    <p v-else class="muted">修改上游字段后,这里会显示受影响的目标映射(其余映射保持原样)。</p>
  </div>
</template>

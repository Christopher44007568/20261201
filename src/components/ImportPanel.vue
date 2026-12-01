<script setup lang="ts">
import { ref } from 'vue';
import { sampleInput } from '../data/sample';
import type { EngineInput } from '../engine/types';
import { useStore } from '../store';

const store = useStore();
const jsonText = ref('');
const error = ref('');
const emit = defineEmits<{ (e: 'loaded'): void }>();

function loadSample() {
  store.loadInput(structuredClone(sampleInput));
  error.value = '';
  emit('loaded');
}

function loadJson() {
  try {
    const parsed = JSON.parse(jsonText.value) as EngineInput;
    if (!Array.isArray(parsed.headers) || !Array.isArray(parsed.targets) || !parsed.vocab) {
      throw new Error('缺少 headers / targets / vocab 字段');
    }
    store.loadInput(parsed);
    error.value = '';
    emit('loaded');
  } catch (e) {
    error.value = `JSON 解析失败: ${(e as Error).message}`;
  }
}
</script>

<template>
  <div class="panel">
    <h2>数据导入(多层表头 / 目标 Schema / 词表)</h2>
    <div class="row">
      <div class="col">
        <p class="muted">
          粘贴 EngineInput JSON({ headers, targets, vocab }),或加载内置示例:
          中英混合表头、全角字符、缩略词 QTY、别名循环(昵称/网名/nickname)、
          复合地址字段、一目标多来源。
        </p>
        <button class="primary" @click="loadSample">加载内置示例</button>
      </div>
      <div class="col">
        <textarea v-model="jsonText" placeholder='{"headers":[...],"targets":[...],"vocab":{...}}'></textarea>
        <div style="margin-top: 6px">
          <button @click="loadJson">从 JSON 导入</button>
          <span v-if="error" style="color: var(--err); margin-left: 8px">{{ error }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

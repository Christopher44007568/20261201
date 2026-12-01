<script setup lang="ts">
import { ref } from 'vue';
import { describeOp } from '../engine/transforms';
import type { TransformOp } from '../engine/types';
import { useStore } from '../store';

const props = defineProps<{ targetId: string; transforms: TransformOp[] }>();
const store = useStore();

const kind = ref<TransformOp['kind']>('trim');
const paramA = ref('');
const paramB = ref('');

function buildOp(): TransformOp | null {
  switch (kind.value) {
    case 'trim':
      return { kind: 'trim' };
    case 'fullToHalf':
      return { kind: 'fullToHalf' };
    case 'halfToFull':
      return { kind: 'halfToFull' };
    case 'case':
      return { kind: 'case', mode: paramA.value === 'upper' ? 'upper' : 'lower' };
    case 'toNumber':
      return { kind: 'toNumber' };
    case 'toDate':
      return { kind: 'toDate', format: paramA.value || 'YYYY-MM-DD' };
    case 'unit':
      if (!paramA.value || !paramB.value) return null;
      return { kind: 'unit', from: paramA.value, to: paramB.value };
    case 'map': {
      try {
        return { kind: 'map', dict: JSON.parse(paramA.value || '{}') };
      } catch {
        return null;
      }
    }
  }
}

function add() {
  const op = buildOp();
  if (!op) return;
  store.setTransforms(props.targetId, [...props.transforms, op]);
  paramA.value = '';
  paramB.value = '';
}

function removeAt(index: number) {
  store.setTransforms(
    props.targetId,
    props.transforms.filter((_, i) => i !== index),
  );
}

function needsParamA() {
  return ['case', 'toDate', 'unit', 'map'].includes(kind.value);
}

function needsParamB() {
  return kind.value === 'unit';
}

function paramAPlaceholder() {
  const map: Record<string, string> = {
    case: 'upper / lower',
    toDate: '格式,如 YYYY-MM-DD',
    unit: '源单位,如 克',
    map: '字典 JSON',
  };
  return map[kind.value] ?? '';
}
</script>

<template>
  <div>
    <span v-for="(op, i) in transforms" :key="i" class="chain-op">
      {{ describeOp(op) }}
      <button style="border: none; padding: 0 2px" title="移除" @click="removeAt(i)">×</button>
    </span>
    <span v-if="!transforms.length" class="muted">(无转换)</span>
    <div style="margin-top: 4px">
      <select v-model="kind">
        <option value="trim">trim</option>
        <option value="fullToHalf">全角→半角</option>
        <option value="halfToFull">半角→全角</option>
        <option value="case">大小写</option>
        <option value="toNumber">数值化</option>
        <option value="toDate">日期格式化</option>
        <option value="unit">单位换算</option>
        <option value="map">字典映射</option>
      </select>
      <input
        v-if="needsParamA()"
        v-model="paramA"
        type="text"
        :placeholder="paramAPlaceholder()"
        style="width: 130px; margin-left: 4px"
      />
      <input
        v-if="needsParamB()"
        v-model="paramB"
        type="text"
        placeholder="目标单位,如 kg"
        style="width: 110px; margin-left: 4px"
      />
      <button style="margin-left: 4px" @click="add">+ 添加</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import EvidencePicker from './EvidencePicker.vue'
import type { Evidence, Fact } from '../lib/types'

const props = defineProps<{
  fact: Fact
  evidence: Evidence[]
  duplicateIds: string[]
}>()

const emit = defineEmits<{
  close: []
  save: [evidenceIds: string[]]
}>()

const selectedIds = ref<string[]>([...props.fact.evidenceIds])
</script>

<template>
  <BaseModal
    :title="`调整 ${fact.code} 的证据关联`"
    subtitle="EVIDENCE LINKS"
    width="720px"
    @close="emit('close')"
  >
    <div class="modal-fact-context">
      <span class="fact-code">{{ fact.code }}</span>
      <div>
        <strong>{{ fact.title }}</strong>
        <p>{{ fact.statement }}</p>
      </div>
    </div>
    <EvidencePicker
      v-model="selectedIds"
      :evidence="evidence"
      :duplicate-ids="duplicateIds"
      empty-text="证据台账为空，请先导入本地材料"
    />
    <template #footer>
      <button class="button secondary" type="button" @click="emit('close')">取消</button>
      <button class="button primary" type="button" @click="emit('save', selectedIds)">
        保存关联 · {{ selectedIds.length }} 条
      </button>
    </template>
  </BaseModal>
</template>

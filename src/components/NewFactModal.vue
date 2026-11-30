<script setup lang="ts">
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import EvidencePicker from './EvidencePicker.vue'
import type { Evidence, Fact, FactCategory } from '../lib/types'

defineProps<{
  evidence: Evidence[]
  duplicateIds: string[]
}>()

const emit = defineEmits<{
  close: []
  create: [fact: Omit<Fact, 'id' | 'code'>]
}>()

const categories: FactCategory[] = ['时间', '程序', '数据', '人物', '文件']
const title = ref('')
const statement = ref('')
const eventDate = ref('2026-03-01')
const location = ref('')
const category = ref<FactCategory>('时间')
const evidenceIds = ref<string[]>([])
const editorNote = ref('')
const error = ref('')

function submit() {
  if (!title.value.trim() || !statement.value.trim() || !eventDate.value) {
    error.value = '请补全事实标题、陈述和事件日期。'
    return
  }
  emit('create', {
    title: title.value.trim(),
    statement: statement.value.trim(),
    eventDate: eventDate.value,
    location: location.value.trim() || '地点未记',
    category: category.value,
    evidenceIds: evidenceIds.value,
    editorNote: editorNote.value.trim(),
  })
}
</script>

<template>
  <BaseModal title="新增事实节点" subtitle="NEW FACT" width="760px" @close="emit('close')">
    <div class="form-grid">
      <label class="field span-2">
        <span>事实标题</span>
        <input v-model="title" placeholder="例：补偿方案首次公示时间" autofocus />
      </label>
      <label class="field span-2">
        <span>待核陈述</span>
        <textarea v-model="statement" rows="3" placeholder="用可验证的陈述描述该事实节点" />
      </label>
      <label class="field">
        <span>事件日期</span>
        <input v-model="eventDate" type="date" />
      </label>
      <label class="field">
        <span>地点 / 机构</span>
        <input v-model="location" placeholder="例：城北社区" />
      </label>
      <label class="field">
        <span>事实类别</span>
        <select v-model="category">
          <option v-for="item in categories" :key="item">{{ item }}</option>
        </select>
      </label>
      <label class="field">
        <span>编辑备注</span>
        <input v-model="editorNote" placeholder="可选" />
      </label>
    </div>
    <div class="form-section-title">
      <span>关联证据</span>
      <small>也可稍后在事实核验单中调整</small>
    </div>
    <EvidencePicker
      v-model="evidenceIds"
      :evidence="evidence"
      :duplicate-ids="duplicateIds"
      empty-text="尚未导入证据，先创建空事实也可以"
    />
    <p v-if="error" class="form-error">{{ error }}</p>
    <template #footer>
      <button class="button secondary" type="button" @click="emit('close')">取消</button>
      <button class="button primary" type="button" @click="submit">创建事实节点</button>
    </template>
  </BaseModal>
</template>

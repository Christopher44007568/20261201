<script setup lang="ts">
import {
  CheckCircle2,
  Database,
  Download,
  FileStack,
  Hash,
  ListChecks,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-vue-next'
import BaseModal from './BaseModal.vue'
import type { EvidencePackage } from '../lib/types'

defineProps<{
  bundle: EvidencePackage
}>()

const emit = defineEmits<{
  close: []
  download: []
}>()
</script>

<template>
  <BaseModal title="导出复审证据包" subtitle="REVIEW PACKAGE" width="780px" @close="emit('close')">
    <div class="integrity-banner" :class="{ failed: !bundle.integrity.consistent }">
      <div class="integrity-icon">
        <ShieldCheck v-if="bundle.integrity.consistent" :size="24" />
        <TriangleAlert v-else :size="24" />
      </div>
      <div>
        <strong>{{ bundle.integrity.consistent ? '数量核对通过，可生成证据包' : '数量核对未通过' }}</strong>
        <p>界面计数、文件清单和引用编号已完成逐条比对。</p>
      </div>
      <span class="integrity-code">{{ bundle.packageId }}</span>
    </div>

    <div class="integrity-grid">
      <div class="integrity-item">
        <span><Database :size="16" /><small>界面证据计数</small></span>
        <strong>{{ bundle.integrity.uiEvidenceCount }}</strong>
        <em>条</em>
      </div>
      <div class="integrity-item">
        <span><FileStack :size="16" /><small>文件清单</small></span>
        <strong>{{ bundle.integrity.fileManifestCount }}</strong>
        <em>项</em>
      </div>
      <div class="integrity-item">
        <span><Hash :size="16" /><small>引用编号</small></span>
        <strong>{{ bundle.integrity.citationCount }}</strong>
        <em>个</em>
      </div>
      <div class="integrity-item">
        <span><ListChecks :size="16" /><small>编号唯一</small></span>
        <strong>{{ bundle.integrity.uniqueCitationCount }}</strong>
        <em>/ {{ bundle.integrity.citationCount }}</em>
      </div>
    </div>

    <div class="export-section-head">
      <div>
        <strong>文件与引用对应预览</strong>
        <p>每条证据都对应一个文件条目和一个唯一引用编号。</p>
      </div>
      <span>{{ bundle.fileManifest.length }} / {{ bundle.fileManifest.length }}</span>
    </div>

    <div class="manifest-preview">
      <div class="manifest-head">
        <span>引用</span><span>文件</span><span>来源</span><span>事实</span>
      </div>
      <div v-for="item in bundle.fileManifest" :key="item.evidenceId" class="manifest-row">
        <span class="manifest-citation">{{ item.citation }}</span>
        <span class="manifest-file">
          <strong>{{ item.fileName }}</strong>
          <small>{{ (item.fileSize / 1024).toFixed(1) }} KB</small>
        </span>
        <span>{{ item.source }}</span>
        <span>{{ bundle.citationIndex.find((entry) => entry.evidenceId === item.evidenceId)?.linkedFacts.length ?? 0 }} 个</span>
      </div>
    </div>

    <div class="export-summary">
      <span><CheckCircle2 :size="15" />{{ bundle.summary.factCount }} 个事实节点</span>
      <span><CheckCircle2 :size="15" />{{ bundle.summary.issueCount }} 条复核问题</span>
      <span :class="{ warn: bundle.summary.invalidFactCount > 0 }">
        <TriangleAlert v-if="bundle.summary.invalidFactCount" :size="15" />
        <CheckCircle2 v-else :size="15" />
        {{ bundle.summary.invalidFactCount }} 个失效事实
      </span>
    </div>

    <template #footer>
      <button class="button secondary" type="button" @click="emit('close')">继续核对</button>
      <button class="button primary download-button" type="button" @click="emit('download')">
        <Download :size="17" />
        下载 JSON 证据包
      </button>
    </template>
  </BaseModal>
</template>

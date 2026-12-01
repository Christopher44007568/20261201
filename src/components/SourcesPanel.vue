<script setup lang="ts">
import { useLibrary } from '../composables/useLibrary'
import { toBibtex, toCsv, downloadText } from '../lib/exporters'

const { state, removeSource, runValidation, generateMissingKeys, resetAll } = useLibrary()

function exportBib() {
  downloadText('repaired-references.bib', toBibtex(state.entries), 'application/x-bibtex')
}
function exportCsv() {
  downloadText('repaired-references.csv', toCsv(state.entries), 'text/csv')
}
function exportManuscript() {
  downloadText('synced-manuscript.txt', state.documentText, 'text/plain')
}
</script>

<template>
  <div class="grid two">
    <div class="card">
      <h2>数据来源（{{ state.sources.length }}）</h2>
      <div v-if="state.sources.length === 0" class="empty-state">尚未导入任何来源</div>
      <div v-for="source in state.sources" :key="source.id" class="source-row">
        <div>
          <strong>{{ source.name }}</strong>
          <div class="muted small">
            {{ source.format.toUpperCase() }} · {{ source.entryCount }} 条 ·
            {{ new Date(source.importedAt).toLocaleString() }}
          </div>
        </div>
        <button class="danger" @click="removeSource(source.id)">移除并清除条目</button>
      </div>
      <h3>校验规则</h3>
      <label class="source-row" style="border: none; padding: 6px 0">
        <input type="checkbox" style="width: auto" v-model="state.options.requireDoi" @change="runValidation" />
        <span>要求 DOI（学术期刊条目）</span>
      </label>
      <label class="source-row" style="border: none; padding: 6px 0">
        <input type="checkbox" style="width: auto" v-model="state.options.requireIssue" @change="runValidation" />
        <span>要求期刊文章填写期号</span>
      </label>
      <label class="source-row" style="border: none; padding: 6px 0">
        <input type="checkbox" style="width: auto" v-model="state.options.requireVolumeForArticle" @change="runValidation" />
        <span>要求期刊文章填写卷号</span>
      </label>
      <label class="source-row" style="border: none; padding: 6px 0">
        <input type="checkbox" style="width: auto" v-model="state.options.checkUncited" @change="runValidation" />
        <span>检查未被正文引用的书目条目</span>
      </label>
    </div>

    <div class="card">
      <h2>修复与导出</h2>
      <p class="muted small">所有导出文件由浏览器本地生成，可直接替换原书目或提交给排版流程。</p>
      <div class="toolbar">
        <button class="primary" :disabled="state.entries.length === 0" @click="exportBib">导出修复后 BibTeX</button>
        <button :disabled="state.entries.length === 0" @click="exportCsv">导出修复后 CSV</button>
        <button :disabled="!state.documentText" @click="exportManuscript">导出同步后正文</button>
      </div>
      <h3>批量操作</h3>
      <div class="toolbar">
        <button @click="generateMissingKeys">为缺失项生成引用键</button>
        <button class="danger" @click="resetAll">清空全部本地数据</button>
      </div>
      <h3>本地隐私说明</h3>
      <ul class="issue-list small muted">
        <li>不连接后端、模型 API、云存储或平台账号</li>
        <li>文件解析、去重、校验和导出全部在当前浏览器进程完成</li>
        <li>会话数据仅保存在 localStorage，清空数据或站点存储后立即删除</li>
      </ul>
    </div>
  </div>
</template>

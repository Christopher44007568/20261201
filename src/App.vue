<script setup lang="ts">
import { ref } from 'vue';
import ConflictPanel from './components/ConflictPanel.vue';
import HeaderEditor from './components/HeaderEditor.vue';
import ImportPanel from './components/ImportPanel.vue';
import MappingTable from './components/MappingTable.vue';
import { useStore } from './store';

const store = useStore();
const coverage = store.coverage;
const notice = ref('');

function onSave() {
  store.save();
  notice.value = '配置已保存到浏览器 localStorage。';
}

function onRestore() {
  notice.value = store.restore()
    ? '已恢复保存的配置:覆盖率、冲突清单与转换结果与保存时完全一致。'
    : '没有找到已保存的配置。';
}

function onExport() {
  const blob = new Blob([store.save()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'schema-mapping-config.json';
  a.click();
  URL.revokeObjectURL(url);
}

function onImportFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  file.text().then((text) => {
    notice.value = store.restore(text) ? '已从文件恢复配置。' : '文件内容无效。';
  });
}
</script>

<template>
  <h1>Schema 映射编排器</h1>

  <div class="panel">
    <div class="row" style="align-items: center">
      <div class="col">
        <h2>映射覆盖率</h2>
        <div class="progress">
          <div :style="{ width: `${coverage.percent * 100}%` }"></div>
        </div>
        <p class="muted">
          已映射 {{ coverage.mapped }} / {{ coverage.total }} 个目标字段({{
            (coverage.percent * 100).toFixed(0)
          }}%)
        </p>
      </div>
      <div>
        <button class="primary" @click="onSave">保存配置</button>
        <button style="margin-left: 6px" @click="onRestore">恢复配置</button>
        <button style="margin-left: 6px" @click="onExport">导出 JSON</button>
        <label style="margin-left: 6px">
          <input type="file" accept=".json" style="display: none" @change="onImportFile" />
          <span class="tag" style="cursor: pointer">导入 JSON</span>
        </label>
      </div>
    </div>
    <p v-if="notice" class="muted">{{ notice }}</p>
  </div>

  <ImportPanel />
  <HeaderEditor />
  <MappingTable />
  <ConflictPanel />
</template>

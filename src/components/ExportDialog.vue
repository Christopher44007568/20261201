<script setup lang="ts">
import { computed, ref } from "vue";
import {
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  FileText,
  ShieldCheck,
  X,
} from "lucide-vue-next";
import ModalShell from "./ModalShell.vue";
import { formatDateTime, reportToMarkdown } from "../domain";
import type { ExportReport } from "../types";

const props = defineProps<{
  report: ExportReport;
}>();

const emit = defineEmits<{ close: [] }>();
const copied = ref(false);

const markdown = computed(() => reportToMarkdown(props.report));

function download(content: string, extension: "md" | "json", type: string) {
  const date = new Date().toISOString().slice(0, 10);
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `审稿意见汇总-${date}.${extension}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function downloadJson() {
  download(JSON.stringify(props.report, null, 2), "json", "application/json;charset=utf-8");
}

function downloadMarkdown() {
  download(markdown.value, "md", "text/markdown;charset=utf-8");
}

async function copyMarkdown() {
  try {
    await navigator.clipboard.writeText(markdown.value);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 2000);
  } catch {
    copied.value = false;
  }
}
</script>

<template>
  <ModalShell
    title="导出审稿汇总"
    eyebrow="EXPORT PREVIEW"
    subtitle="导出内容与当前工作区实时一致；下面列出全部剩余未合并意见，数量可在下载文件中逐项核对。"
    width="780px"
    @close="emit('close')"
  >
    <div class="export-hero">
      <div class="export-doc">
        <p class="eyebrow">DOCUMENT</p>
        <h3>{{ report.document.title }}</h3>
        <span>{{ report.document.version }} · {{ report.document.paragraphCount }} 个段落</span>
      </div>
      <div class="export-time">
        <span>导出时间</span>
        <strong>{{ formatDateTime(report.exportedAt) }}</strong>
      </div>
    </div>

    <div class="export-metrics">
      <div>
        <span>审稿来源</span>
        <strong>{{ report.totals.sourceAnnotations }}</strong>
        <small>条原表述</small>
      </div>
      <div>
        <span>意见组</span>
        <strong>{{ report.totals.activeGroups }}</strong>
        <small>已合并 {{ report.totals.mergedGroups }} 组</small>
      </div>
      <div class="accent">
        <span>剩余未合并</span>
        <strong>{{ report.totals.unmergedGroups }}</strong>
        <small>组，逐项列于下方</small>
      </div>
      <div :class="{ warning: report.totals.invalidAnchors }">
        <span>锚点例外</span>
        <strong>{{ report.totals.invalidAnchors }}</strong>
        <small>失效 · {{ report.totals.relocatedAnchors }} 条重定位</small>
      </div>
    </div>

    <div class="export-validation">
      <span :class="{ ok: report.validation.unmergedCountMatches }">
        <CheckCircle2 :size="14" />
        未合并数量一致：{{ report.totals.unmergedGroups }} =
        {{ report.unmergedGroups.length }}
      </span>
      <span :class="{ ok: report.validation.memberConservation }">
        <ShieldCheck :size="14" />
        成员守恒：{{ report.validation.activeMemberCount }} /
        {{ report.validation.annotatedSourceCount }}
      </span>
      <span class="ok">
        <Check :size="14" />
        导出顺序：{{ report.groups.length }} 组
      </span>
    </div>

    <div class="export-unmerged">
      <div class="export-section-head">
        <div>
          <span>剩余未合并意见</span>
          <b>{{ report.unmergedGroups.length }} 组</b>
        </div>
        <span>与导出文件中的 unmergedGroups 数组一致</span>
      </div>
      <div v-if="report.unmergedGroups.length" class="unmerged-list">
        <div
          v-for="group in report.unmergedGroups"
          :key="group.id"
          class="unmerged-row"
        >
          <span class="unmerged-order">{{ String(group.order).padStart(2, "0") }}</span>
          <span class="unmerged-title">{{ group.title }}</span>
          <span class="unmerged-tags">
            {{ group.tags.slice(0, 2).map((tag) => `#${tag}`).join(" ") }}
          </span>
          <span class="unmerged-count">{{ group.memberCount }} 条</span>
          <span v-if="group.memberStates.invalid" class="unmerged-warning">
            {{ group.memberStates.invalid }} 失效
          </span>
        </div>
      </div>
      <p v-else class="unmerged-empty">
        当前所有意见均已合并或处于多来源意见组中。
      </p>
    </div>

    <details class="export-details">
      <summary>导出字段与操作记录</summary>
      <div class="export-detail-grid">
        <div>
          <strong>JSON</strong>
          <span>含分组、逐条来源快照、失效状态、操作记录与校验结果。</span>
        </div>
        <div>
          <strong>Markdown</strong>
          <span>适合直接粘贴到修订说明、邮件或评审汇报。</span>
        </div>
        <div>
          <strong>操作记录</strong>
          <span>{{ report.decisions.length }} 条合并、拆分、排序与锚点解析记录。</span>
        </div>
      </div>
    </details>

    <template #footer>
      <button class="button button-ghost" type="button" @click="emit('close')">
        <X :size="15" />
        关闭
      </button>
      <button class="button button-ghost" type="button" @click="copyMarkdown">
        <Check v-if="copied" :size="14" />
        <Copy v-else :size="14" />
        {{ copied ? "已复制" : "复制 Markdown" }}
      </button>
      <button class="button button-secondary" type="button" @click="downloadJson">
        <FileJson :size="15" />
        下载 JSON
      </button>
      <button class="button button-primary" type="button" @click="downloadMarkdown">
        <FileText :size="15" />
        下载 Markdown
      </button>
    </template>
  </ModalShell>
</template>

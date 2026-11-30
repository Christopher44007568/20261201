<script setup lang="ts">
import { computed, ref } from "vue";
import {
  CheckCircle2,
  FileJson,
  Info,
  Upload,
  X,
} from "lucide-vue-next";
import ModalShell from "./ModalShell.vue";
import { parseImportPayload } from "../composables/useReviewWorkspace";

const emit = defineEmits<{
  close: [];
  confirm: [raw: string];
}>();

const SAMPLE = `{
  "annotations": [
    {
      "reviewer": "顾言",
      "paragraph": 8,
      "quote": "老年人更在意机动车礼让与路面高差",
      "comment": "建议补充老年样本的分层比例，避免把年龄差异写成单一结论。",
      "tags": ["公平性", "样本"]
    },
    {
      "reviewer": "顾言",
      "paragraph": 9,
      "quote": "同步改善街道界面的可识别性",
      "comment": "可识别性与连续性的关系需要在讨论中明确。",
      "tags": ["概念", "建议"]
    }
  ]
}`;

const raw = ref("");
const fileName = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);

const validation = computed(() => {
  if (!raw.value.trim()) {
    return { ok: false, error: "", count: 0, reviewers: 0, tags: 0 };
  }
  try {
    const payload = parseImportPayload(raw.value);
    const reviewers = new Set(payload.annotations.map((item) => item.reviewer));
    const tags = new Set(payload.annotations.flatMap((item) => item.tags));
    return {
      ok: true,
      error: "",
      count: payload.annotations.length,
      reviewers: reviewers.size,
      tags: tags.size,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "导入内容无法解析",
      count: 0,
      reviewers: 0,
      tags: 0,
    };
  }
});

function useSample() {
  raw.value = SAMPLE;
  fileName.value = "示例批注.json";
}

async function readFile(file: File | undefined) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".json")) {
    fileName.value = file.name;
    raw.value = "{}";
    return;
  }
  fileName.value = file.name;
  raw.value = await file.text();
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  void readFile(input.files?.[0]);
}

function onDrop(event: DragEvent) {
  dragging.value = false;
  void readFile(event.dataTransfer?.files[0]);
}

function confirm() {
  if (!validation.value.ok) return;
  emit("confirm", raw.value);
}
</script>

<template>
  <ModalShell
    title="导入审稿批注"
    eyebrow="LOCAL IMPORT"
    subtitle="支持多位审稿人的引用文本、批注与主题标签。文件只在当前浏览器中解析。"
    width="720px"
    @close="emit('close')"
  >
    <div class="import-layout">
      <div class="import-main">
        <div
          class="file-drop"
          :class="{ dragging }"
          @dragenter.prevent="dragging = true"
          @dragover.prevent
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <div class="file-drop-icon"><FileJson :size="21" /></div>
          <div>
            <strong>{{ fileName || "拖入 JSON 文件" }}</strong>
            <span>或从设备选择，支持批注数组格式</span>
          </div>
          <button class="button button-small" type="button" @click="fileInput?.click()">
            <Upload :size="14" />
            选择文件
          </button>
          <input
            ref="fileInput"
            class="visually-hidden"
            type="file"
            accept=".json,application/json"
            @change="onFileChange"
          />
        </div>

        <div class="import-paste-head">
          <span>或直接粘贴 JSON</span>
          <button class="text-button" type="button" @click="useSample">
            填入示例
          </button>
        </div>
        <textarea
          v-model="raw"
          class="import-editor"
          rows="13"
          spellcheck="false"
          placeholder='{ "annotations": [ { "reviewer": "审稿人", "paragraph": 1, "quote": "引用文本", "comment": "批注", "tags": ["标签"] } ] }'
          @input="fileName = ''"
        />
      </div>

      <aside class="import-aside">
        <div class="import-check" :class="{ valid: validation.ok }">
          <CheckCircle2 v-if="validation.ok" :size="18" />
          <Info v-else :size="18" />
          <div>
            <strong>{{ validation.ok ? "格式校验通过" : "等待有效内容" }}</strong>
            <span v-if="validation.ok">
              {{ validation.count }} 条批注 · {{ validation.reviewers }} 位审稿人 ·
              {{ validation.tags }} 个标签
            </span>
            <span v-else-if="validation.error">{{ validation.error }}</span>
            <span v-else>批注将逐条建立意见组，并立即解析锚点。</span>
          </div>
        </div>

        <div class="import-spec">
          <p class="eyebrow">FIELDS</p>
          <dl>
            <div><dt>reviewer</dt><dd>审稿人姓名</dd></div>
            <div><dt>paragraph</dt><dd>段落序号或 ID</dd></div>
            <div><dt>quote</dt><dd>引用原文</dd></div>
            <div><dt>comment</dt><dd>批注正文</dd></div>
            <div><dt>tags</dt><dd>主题标签数组</dd></div>
          </dl>
        </div>

        <div class="import-note">
          未找到的引用不会丢失，会进入“明确失效”状态并保留原锚点。
        </div>
      </aside>
    </div>

    <template #footer>
      <button class="button button-ghost" type="button" @click="emit('close')">
        <X :size="15" />
        取消
      </button>
      <button
        class="button button-primary"
        type="button"
        :disabled="!validation.ok"
        @click="confirm"
      >
        <Upload :size="15" />
        导入 {{ validation.count || "" }} 条批注
      </button>
    </template>
  </ModalShell>
</template>

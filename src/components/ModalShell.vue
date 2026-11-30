<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { X } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    title: string;
    eyebrow?: string;
    subtitle?: string;
    width?: string;
  }>(),
  { eyebrow: "", subtitle: "", width: "620px" },
);

const emit = defineEmits<{ close: [] }>();

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close");
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop" role="presentation" @mousedown.self="emit('close')">
      <section
        class="modal-shell"
        :style="{ '--modal-width': props.width }"
        role="dialog"
        aria-modal="true"
        :aria-label="props.title"
      >
        <header class="modal-head">
          <div>
            <p v-if="props.eyebrow" class="eyebrow">{{ props.eyebrow }}</p>
            <h2>{{ props.title }}</h2>
            <p v-if="props.subtitle" class="modal-subtitle">
              {{ props.subtitle }}
            </p>
          </div>
          <button class="icon-button" type="button" aria-label="关闭" @click="emit('close')">
            <X :size="18" />
          </button>
        </header>
        <div class="modal-body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="modal-footer">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>

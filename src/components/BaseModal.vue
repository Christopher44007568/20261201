<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { X } from 'lucide-vue-next'

defineProps<{
  title: string
  subtitle?: string
  width?: string
}>()

const emit = defineEmits<{
  close: []
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop" @mousedown.self="emit('close')">
      <section class="modal-card" :style="{ maxWidth: width ?? '620px' }">
        <header class="modal-header">
          <div>
            <p v-if="subtitle" class="eyebrow">{{ subtitle }}</p>
            <h2>{{ title }}</h2>
          </div>
          <button class="icon-button quiet" type="button" aria-label="关闭" @click="emit('close')">
            <X :size="19" />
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

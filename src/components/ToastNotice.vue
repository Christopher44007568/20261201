<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{
  toast: { message: string; tone: 'success' | 'info' | 'warning' } | null
}>()
</script>

<template>
  <Transition name="toast">
    <div v-if="toast" class="toast-notice" :class="`is-${toast.tone}`">
      <span class="toast-icon">
        <AppIcon :name="toast.tone === 'warning' ? 'warning' : toast.tone === 'info' ? 'info' : 'check'" :size="15" />
      </span>
      <span>{{ toast.message }}</span>
    </div>
  </Transition>
</template>

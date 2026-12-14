<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useContentStore } from '@/stores/content'
import { useI18n } from '@/composables/useI18n'

/**
 * Renders an image by stable id. If the image is not generated yet (or fails to
 * load) a deliberate placeholder with the alt text is shown — never a broken icon.
 */
const props = withDefaults(defineProps<{ imageId?: string; ratio?: string; compact?: boolean }>(), { ratio: '16 / 9', compact: false })
const content = useContentStore()
const { lang } = useI18n()
const failed = ref(false)
const url = computed(() => (props.imageId ? content.imageUrl(props.imageId) : null))
const alt = computed(() => (props.imageId ? content.images.alt(props.imageId, lang.value === 'en' ? 'en' : 'zh') : ''))
watch(url, () => (failed.value = false))
</script>

<template>
  <figure v-if="imageId" class="smart-image" :style="{ aspectRatio: ratio }" :data-image-id="imageId">
    <img v-if="url && !failed" :src="url" :alt="alt" loading="lazy" decoding="async" @error="failed = true" />
    <div v-else class="ph" role="img" :aria-label="alt" data-testid="image-placeholder">
      <span class="icon" aria-hidden="true">🖼️</span>
      <span v-if="!compact" class="small">{{ alt }}</span>
      <span v-if="!compact" class="tag">{{ imageId }}</span>
    </div>
  </figure>
</template>

<style scoped>
.smart-image { margin: 0; width: 100%; border-radius: 10px; overflow: hidden; background: var(--bg2); border: 1px solid var(--line); }
img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ph { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.3rem; color: var(--muted); text-align: center; padding: 0.6rem; background: repeating-linear-gradient(45deg, var(--bg2), var(--bg2) 12px, var(--card) 12px, var(--card) 24px); }
.icon { font-size: 1.6rem; }
</style>

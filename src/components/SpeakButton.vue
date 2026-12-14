<script setup lang="ts">
import { ref } from 'vue'
import { sayOnce } from '@/services'
import { useSettingsStore } from '@/stores/settings'
import { useContentStore } from '@/stores/content'
import { voiceOptions } from '@/services'

const props = defineProps<{ text: string; speaker?: string; lang?: 'en' | 'zh'; label?: string }>()
const settings = useSettingsStore()
const content = useContentStore()
const busy = ref(false)
async function speak() {
  busy.value = true
  try {
    const lang = props.lang ?? 'en'
    await sayOnce(props.text, settings.s, { lang, ...voiceOptions(content.character(props.speaker), lang) })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <button class="small ghost" :aria-label="label ?? 'Play'" :class="{ active: busy }" data-testid="speak-btn" @click="speak">🔊<span v-if="label">{{ label }}</span></button>
</template>

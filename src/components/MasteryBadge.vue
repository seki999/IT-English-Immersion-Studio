<script setup lang="ts">
import { computed } from 'vue'
import { useProgressStore } from '@/stores/progress'

const props = defineProps<{ itemId: string }>()
const progress = useProgressStore()
const p = computed(() => progress.get(props.itemId))
const names = ['new', 'recognized', 'understood', 'recalled', 'used', 'free']
</script>

<template>
  <span class="tag" :class="{ ok: (p?.mastery ?? 0) >= 4, warn: (p?.mastery ?? 0) > 0 && (p?.mastery ?? 0) < 4 }" :title="`mastery ${p?.mastery ?? 0}/5`">
    L{{ p?.mastery ?? 0 }} {{ names[p?.mastery ?? 0] }}
  </span>
</template>

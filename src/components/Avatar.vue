<script setup lang="ts">
import { computed } from 'vue'
import type { Character } from '@/types/schema'

/**
 * Simple SVG avatar. Mouth opening follows the speech loudness level (0..1).
 * This is volume-driven animation only — it is NOT phoneme-accurate lip sync.
 */
const props = withDefaults(defineProps<{ character?: Character; level?: number; speaking?: boolean; size?: number }>(), { level: 0, speaking: false, size: 72 })
const a = computed(() => props.character?.avatar ?? { skin: '#e0b48a', hair: '#334155', shirt: '#475569', hairStyle: 'short' as const, glasses: false })
const mouth = computed(() => (props.speaking ? 1.5 + Math.min(1, props.level) * 7 : 1.2))
const initials = computed(() => (props.character?.name ?? 'You').split(' ').map((p) => p[0]).join('').slice(0, 2))
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 100 100" role="img" :aria-label="character?.name ?? 'You'" :class="{ speaking }">
    <circle cx="50" cy="50" r="48" fill="var(--card2)" :stroke="speaking ? 'var(--accent)' : 'var(--line)'" stroke-width="3" />
    <path d="M18 100 Q50 66 82 100 Z" :fill="a.shirt" />
    <ellipse v-if="a.hairStyle === 'long'" cx="50" cy="48" rx="27" ry="31" :fill="a.hair" />
    <circle cx="50" cy="44" r="21" :fill="a.skin" />
    <path v-if="a.hairStyle !== 'bald'" :d="a.hairStyle === 'curly' ? 'M28 40 Q30 18 50 20 Q72 18 72 40 Q66 30 50 30 Q34 30 28 40Z' : 'M29 40 Q30 21 50 22 Q70 21 71 40 Q62 31 50 31 Q38 31 29 40Z'" :fill="a.hair" />
    <circle v-if="a.hairStyle === 'bun'" cx="50" cy="19" r="7" :fill="a.hair" />
    <circle cx="42" cy="44" r="2.2" fill="#1f2937" />
    <circle cx="58" cy="44" r="2.2" fill="#1f2937" />
    <g v-if="a.glasses" fill="none" stroke="#1f2937" stroke-width="1.4"><circle cx="42" cy="44" r="5" /><circle cx="58" cy="44" r="5" /><line x1="47" y1="44" x2="53" y2="44" /></g>
    <ellipse cx="50" cy="55" rx="5" :ry="mouth" fill="#7f1d1d" />
    <text v-if="!character" x="50" y="92" text-anchor="middle" font-size="11" fill="var(--muted)">{{ initials }}</text>
  </svg>
</template>

<style scoped>
svg { flex-shrink: 0; }
ellipse { transition: ry 0.06s linear; }
</style>

<script setup lang="ts">
import { computed } from 'vue'

/** SVG radar. Axes with value null are drawn as "not assessed" and excluded from the polygon. */
const props = withDefaults(defineProps<{ axes: Array<{ label: string; value: number | null }>; size?: number }>(), { size: 320 })
const c = computed(() => props.size / 2)
const r = computed(() => props.size / 2 - 52)
const pt = (i: number, v: number) => {
  const ang = (Math.PI * 2 * i) / props.axes.length - Math.PI / 2
  return [c.value + Math.cos(ang) * r.value * v, c.value + Math.sin(ang) * r.value * v] as const
}
const poly = computed(() =>
  props.axes
    .map((a, i) => (a.value === null ? null : pt(i, a.value / 100)))
    .filter((p): p is readonly [number, number] => !!p)
    .map((p) => p.join(','))
    .join(' '),
)
</script>

<template>
  <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" role="img" aria-label="Skill radar" data-testid="radar">
    <polygon v-for="lv in [0.25, 0.5, 0.75, 1]" :key="lv" :points="axes.map((_, i) => pt(i, lv).join(',')).join(' ')" fill="none" stroke="var(--line)" />
    <line v-for="(_, i) in axes" :key="'l' + i" :x1="c" :y1="c" :x2="pt(i, 1)[0]" :y2="pt(i, 1)[1]" stroke="var(--line)" />
    <polygon v-if="poly" :points="poly" fill="color-mix(in srgb, var(--accent) 30%, transparent)" stroke="var(--accent)" stroke-width="2" />
    <g v-for="(a, i) in axes" :key="'t' + i">
      <text :x="pt(i, 1.2)[0]" :y="pt(i, 1.2)[1]" text-anchor="middle" dominant-baseline="middle" font-size="11" fill="var(--text)">{{ a.label }}</text>
      <text :x="pt(i, 1.2)[0]" :y="pt(i, 1.2)[1] + 13" text-anchor="middle" font-size="10" :fill="a.value === null ? 'var(--muted)' : 'var(--accent)'">{{ a.value === null ? '未测评' : a.value }}</text>
    </g>
  </svg>
</template>

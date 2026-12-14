<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { GraphEdge, GraphNode, SceneRenderer } from '@/engines/SceneEngine/renderer'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'

/**
 * 3D graph viewer with an automatic 2D fallback (no WebGL, low-power devices
 * or user preference). Three.js is loaded lazily so the 2D app stays light.
 */
const props = withDefaults(defineProps<{ nodes: GraphNode[]; edges: GraphEdge[]; selected?: string | null; tourIds?: string[]; height?: string }>(), {
  selected: null,
  tourIds: () => [],
})
const emit = defineEmits<{ select: [id: string | null] }>()
const settings = useSettingsStore()
const { L } = useI18n()
const host = ref<HTMLElement | null>(null)
const r = shallowRef<SceneRenderer | null>(null)
const mode = ref<'3d' | '2d'>('2d')
const error = ref('')
const touring = ref(false)

const layers = computed(() => [...new Set(props.nodes.map((n) => n.layer).filter((l): l is string => !!l))])
const hiddenLayers = ref(new Set<string>())

async function mount3d() {
  if (!host.value) return
  try {
    const mod = await import('@/engines/SceneEngine/renderer')
    if (!mod.webglAvailable()) throw new Error('WebGL is not available on this device')
    r.value = new mod.SceneRenderer(host.value, {
      labels: settings.s.scene.labels,
      animations: settings.s.scene.animations,
      background: settings.s.theme === 'dark' ? '#0b1120' : '#ffffff',
      onSelect: (id) => emit('select', id),
    })
    r.value.setGraph(props.nodes, props.edges)
    r.value.setOpacity(settings.s.scene.opacity)
    if (props.selected) r.value.select(props.selected)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    mode.value = '2d'
  }
}

function dispose() {
  r.value?.dispose()
  r.value = null
}

async function setMode(m: '3d' | '2d') {
  dispose()
  mode.value = m
  error.value = ''
  if (m === '3d') {
    await new Promise((res) => requestAnimationFrame(res))
    await mount3d()
  }
}

onMounted(() => {
  const pref = settings.s.scene.mode
  const lowPower = (navigator as Navigator & { deviceMemory?: number }).deviceMemory !== undefined && ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) < 3
  void setMode(pref === '2d' || (pref === 'auto' && lowPower) ? '2d' : '3d')
})
onBeforeUnmount(dispose)

watch(() => [props.nodes, props.edges], () => r.value?.setGraph(props.nodes, props.edges))
watch(() => props.selected, (id) => {
  if (!r.value) return
  r.value.select(id ?? null)
  if (id) r.value.focus(id)
})
watch(() => settings.s.theme, () => {
  if (r.value) void setMode('3d')
})
watch(() => settings.s.scene.labels, (v) => r.value?.setLabels(v))
watch(() => settings.s.scene.animations, (v) => r.value?.setAnimations(v))
watch(() => settings.s.scene.opacity, (v) => r.value?.setOpacity(v))

function toggleLayer(l: string) {
  const s = new Set(hiddenLayers.value)
  if (s.has(l)) s.delete(l)
  else s.add(l)
  hiddenLayers.value = s
  r.value?.setLayerVisible(l, !s.has(l))
}
function tour() {
  if (!r.value) return
  if (touring.value) {
    r.value.stopTour()
    touring.value = false
    return
  }
  touring.value = true
  r.value.tour(props.tourIds.length ? props.tourIds : props.nodes.map((n) => n.id), 3500, (id) => emit('select', id))
}

/* 2D fallback layout: project x/z to an SVG */
const box = computed(() => {
  const xs = props.nodes.map((n) => n.position[0])
  const zs = props.nodes.map((n) => n.position[2])
  return { minX: Math.min(...xs, 0) - 3, maxX: Math.max(...xs, 0) + 3, minZ: Math.min(...zs, 0) - 3, maxZ: Math.max(...zs, 0) + 3 }
})
const p2 = (n: GraphNode) => {
  const b = box.value
  return { x: ((n.position[0] - b.minX) / (b.maxX - b.minX || 1)) * 760 + 20, y: ((n.position[2] - b.minZ) / (b.maxZ - b.minZ || 1)) * 380 + 20 }
}
const nodeById = computed(() => new Map(props.nodes.map((n) => [n.id, n])))
const visible = (n?: GraphNode) => !!n && !(n.layer && hiddenLayers.value.has(n.layer))

/* 2D equivalents of the 3D animations, so every device gets the same lesson */
const failed2d = ref(new Set<string>())
const hop2d = ref<string | null>(null)
async function playFlow2d(path: string[], onHop?: (id: string, i: number) => void) {
  for (let i = 0; i < path.length; i++) {
    hop2d.value = path[i]
    onHop?.(path[i], i)
    emit('select', path[i])
    await new Promise((res) => setTimeout(res, 1200))
  }
  hop2d.value = null
}

defineExpose({
  playFlow: (path: string[], onHop?: (id: string, i: number) => void) => (r.value ? r.value.playFlow(path, '#facc15', onHop) : playFlow2d(path, onHop)),
  setFailure: (id: string, v: boolean) => {
    r.value?.setFailure(id, v)
    const s2 = new Set(failed2d.value)
    if (v) s2.add(id)
    else s2.delete(id)
    failed2d.value = s2
  },
  clearFailures: () => {
    r.value?.clearFailures()
    failed2d.value = new Set()
  },
  highlight: (ids: string[]) => r.value?.highlight(ids),
  is3d: () => !!r.value,
})
</script>

<template>
  <div class="col">
    <div class="row small">
      <button class="small" :class="{ active: mode === '3d' }" data-testid="mode-3d" @click="setMode('3d')">3D</button>
      <button class="small" :class="{ active: mode === '2d' }" data-testid="mode-2d" @click="setMode('2d')">2D</button>
      <template v-if="mode === '3d' && r">
        <button class="small" @click="r?.resetView()">⟲ {{ L('Reset view', '重置视角') }}</button>
        <button class="small" data-testid="scene-tour" @click="tour">{{ touring ? '⏹' : '🎥' }} {{ L('Auto tour', '自动导览') }}</button>
        <label><input v-model="settings.s.scene.labels" type="checkbox" /> {{ L('Labels', '标签') }}</label>
        <label><input v-model="settings.s.scene.animations" type="checkbox" /> {{ L('Animation', '动画') }}</label>
        <label>{{ L('Opacity', '透明度') }} <input v-model.number="settings.s.scene.opacity" type="range" min="0.3" max="1" step="0.05" /></label>
      </template>
      <span v-for="l in layers" :key="l" class="tag" style="cursor: pointer" :class="{ warn: hiddenLayers.has(l) }" @click="toggleLayer(l)">{{ hiddenLayers.has(l) ? '◻' : '◼' }} {{ l }}</span>
    </div>
    <p v-if="error" class="notice small">{{ error }} — {{ L('showing 2D view.', '已切换为 2D 视图。') }}</p>
    <div v-show="mode === '3d'" ref="host" class="scene-host" :style="height ? { height } : {}" data-testid="scene-host" />
    <svg v-if="mode === '2d'" viewBox="0 0 800 420" class="scene-2d" role="group" aria-label="2D diagram" data-testid="scene-2d">
      <g v-for="e in edges" :key="e.id">
        <line
          v-if="visible(nodeById.get(e.from)) && visible(nodeById.get(e.to))"
          :x1="p2(nodeById.get(e.from)!).x" :y1="p2(nodeById.get(e.from)!).y" :x2="p2(nodeById.get(e.to)!).x" :y2="p2(nodeById.get(e.to)!).y"
          :stroke="e.color ?? '#64748b'" :stroke-dasharray="e.style === 'dashed' ? '6 4' : undefined" stroke-width="2"
        />
      </g>
      <g v-for="n in nodes.filter((x) => visible(x))" :key="n.id" style="cursor: pointer" :data-node="n.id" @click="emit('select', n.id)">
        <rect :x="p2(n).x - 58" :y="p2(n).y - 17" width="116" height="34" rx="8" :fill="failed2d.has(n.id) ? '#ef4444' : n.color" :opacity="selected && selected !== n.id ? 0.45 : 0.95" :stroke="hop2d === n.id ? '#facc15' : selected === n.id ? '#fff' : 'none'" :stroke-width="hop2d === n.id ? 4 : 2" />
        <text :x="p2(n).x" :y="p2(n).y + 4" text-anchor="middle" font-size="11" fill="#0b1120" font-weight="600">{{ n.label.length > 18 ? n.label.slice(0, 17) + '…' : n.label }}</text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.scene-2d { width: 100%; height: auto; background: var(--bg2); border-radius: 12px; border: 1px solid var(--line); }
</style>

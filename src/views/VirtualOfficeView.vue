<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useContentStore } from '@/stores/content'
import { useI18n } from '@/composables/useI18n'
import { officeGraph } from '@/utils/scene'
import SceneView from '@/components/SceneView.vue'

const content = useContentStore()
const router = useRouter()
const { t, L, lang } = useI18n()
const office = content.office
const graph = computed(() => officeGraph(office, lang.value))
const selected = ref<string | null>(null)
const b = computed(() => office.buildings.find((x) => x.id === selected.value))
const related = computed(() => {
  const x = b.value
  if (!x) return []
  return content.courses
    .filter((c) => c.location === x.id || x.categories.includes(c.category) || c.tags.some((tg) => x.tags.includes(tg)))
    .slice(0, 8)
})
</script>

<template>
  <section>
    <div class="row spread">
      <h1>{{ L('3D Virtual Company', '3D 虚拟公司') }}</h1>
      <span class="small muted">{{ L('Optional — every module is also reachable from the menu.', '可选——所有模块都能从菜单直接进入。') }}</span>
    </div>
    <div class="grid wide" style="grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr); align-items: start">
      <SceneView :nodes="graph.nodes" :edges="graph.edges" :selected="selected" :tour-ids="office.tour" @select="selected = $event" />
      <div class="col">
        <div v-if="b" class="card col" data-testid="building-detail">
          <div class="row spread"><strong>{{ t(b.name) }}</strong><span class="tag">{{ b.layer }}</span></div>
          <p class="small">{{ t(b.description) }}</p>
          <button class="primary" data-testid="enter-building" @click="router.push(b.route)">{{ L('Enter', '进入') }} →</button>
          <details v-if="b.objects.length"><summary class="small">{{ L('Things in this room', '房间里的物品') }}</summary>
            <p v-for="o in b.objects" :key="o.id" class="small"><strong>{{ t(o.label) }}</strong> — {{ t(o.explanation) }}</p>
          </details>
          <div v-if="related.length" class="col small">
            <strong>{{ L('Courses here', '这里的课程') }}</strong>
            <RouterLink v-for="c in related" :key="c.id" :to="`/course/${c.id}`">{{ t(c.title) }}</RouterLink>
          </div>
        </div>
        <div class="card col small">
          <strong>{{ L('Buildings', '建筑') }} ({{ office.buildings.length }})</strong>
          <button v-for="x in office.buildings" :key="x.id" class="small" style="justify-content: flex-start" :class="{ active: selected === x.id }" :data-building="x.id" @click="selected = x.id"><span :style="{ color: x.color }">■</span> {{ t(x.name) }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

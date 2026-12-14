<script setup lang="ts">
import { computed, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { computedDurationMinutes } from '@/engines/ContentEngine/registry'
import SmartImage from '@/components/SmartImage.vue'

const props = defineProps<{ category: string }>()
const content = useContentStore()
const progress = useProgressStore()
const { t, L } = useI18n()
const level = ref(0)
const role = ref('')
const q = ref('')

const titles: Record<string, [string, string, string, string]> = {
  workplace: ['Workplace Scenarios', '职场场景', 'Real situations from global IT teams: stand-ups, reviews, incidents, customers.', '外企 IT 团队的真实场景：站会、评审、故障、客户沟通。'],
  technical: ['Technical English · 3D Models', '技术英语 · 3D 模型', 'Learn to explain architectures while exploring interactive 3D models.', '一边探索交互式 3D 模型，一边学习用英语讲解架构。'],
  shadowing: ['Shadowing', '跟读训练', 'Short, natural sentences for repeat-after and shadowing practice.', '用于复述和影子跟读的地道短句。'],
}
const head = computed(() => titles[props.category] ?? [props.category, props.category, '', ''])
const list = computed(() =>
  (content.registry.byCategory.get(props.category as never) ?? []).filter(
    (c) =>
      (!level.value || c.difficulty === level.value) &&
      (!role.value || c.targetRoles.includes(role.value as never)) &&
      (!q.value || `${c.title.en} ${c.title.zh} ${c.tags.join(' ')}`.toLowerCase().includes(q.value.toLowerCase())),
  ),
)
const roles = computed(() => [...new Set((content.registry.byCategory.get(props.category as never) ?? []).flatMap((c) => c.targetRoles))])
const studied = (id: string) => progress.events.some((e) => e.courseId === id)
</script>

<template>
  <section>
    <h1>{{ L(head[0], head[1]) }}</h1>
    <p class="muted">{{ L(head[2], head[3]) }}</p>
    <div class="row" style="margin: 0.6rem 0">
      <input v-model="q" type="search" :placeholder="L('Filter…', '筛选…')" />
      <select v-model.number="level"><option :value="0">{{ L('All levels', '全部难度') }}</option><option v-for="n in 5" :key="n" :value="n">Lv{{ n }}</option></select>
      <select v-model="role"><option value="">{{ L('All roles', '全部岗位') }}</option><option v-for="r in roles" :key="r" :value="r">{{ r }}</option></select>
      <span class="muted small">{{ list.length }} {{ L('courses', '门课程') }}</span>
    </div>
    <div class="grid wide" data-testid="course-list">
      <RouterLink v-for="c in list" :key="c.id" :to="`/course/${c.id}`" class="card" style="color: inherit" :data-course="c.id">
        <SmartImage v-if="c.scenes[0]?.imageId || c.imageRequests[0]" :image-id="c.scenes[0]?.imageId ?? c.imageRequests[0]?.id" compact />
        <div class="row spread" style="margin-top: 0.5rem"><strong>{{ t(c.title) }}</strong><span v-if="studied(c.id)" class="tag ok">✓</span></div>
        <p v-if="c.summary" class="small muted">{{ t(c.summary) }}</p>
        <div class="row small">
          <span class="tag">Lv{{ c.difficulty }}</span>
          <span class="tag">≈{{ computedDurationMinutes(c) }} min</span>
          <span v-if="c.scene3D" class="tag">3D</span>
          <span v-if="content.isImported(c.id)" class="tag warn">imported</span>
        </div>
      </RouterLink>
    </div>
  </section>
</template>

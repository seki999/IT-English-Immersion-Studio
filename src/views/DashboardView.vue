<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'
import { buildDailyPlan } from '@/engines/ReviewEngine'
import { dashboardStats, recommendLevel } from '@/engines/AdaptiveLearningEngine'
import { computedDurationMinutes } from '@/engines/ContentEngine/registry'
import { fmtMinutes } from '@/utils/scene'

const content = useContentStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const router = useRouter()
const { t, L } = useI18n()

const stats = computed(() => dashboardStats(progress.events, progress.list, content.registry.questions.length))
const plan = computed(() => buildDailyPlan(settings.s.dailyMinutes, settings.s.planSplit, progress.due.length))
const level = computed(() => recommendLevel(progress.events, progress.list, settings.s.level))
const todayMinutes = computed(() => {
  const start = new Date().setHours(0, 0, 0, 0)
  return Math.round(progress.events.filter((e) => e.at >= start).reduce((n, e) => n + e.seconds, 0) / 60)
})
const recent = computed(() => {
  const ids = [...new Set(progress.events.slice().reverse().map((e) => e.courseId).filter((x): x is string => !!x))].slice(0, 4)
  return ids.map((id) => content.course(id)).filter((c) => !!c)
})
const counts = computed(() => {
  const by = (cat: string) => content.registry.byCategory.get(cat as never)?.length ?? 0
  return [
    { to: '/self-introduction', icon: '🙋', en: 'Self-introduction', zh: '自我介绍', n: by('self-introduction') },
    { to: '/interview', icon: '🎤', en: 'Interview questions', zh: '面试题', n: content.registry.questions.length },
    { to: '/workplace', icon: '💼', en: 'Workplace scenarios', zh: '职场场景', n: by('workplace') },
    { to: '/technical', icon: '🧩', en: 'Technical 3D courses', zh: '技术 3D 课程', n: by('technical') },
    { to: '/meetings', icon: '👥', en: 'Meeting episodes', zh: '会议剧集', n: by('meeting') },
    { to: '/vocabulary', icon: '📚', en: 'Collocations', zh: '搭配', n: content.registry.collocations.size },
    { to: '/shadowing', icon: '🔁', en: 'Shadowing courses', zh: '跟读课程', n: by('shadowing') },
    { to: '/tv', icon: '📺', en: 'IT English TV', zh: '英语电视台', n: 12 },
  ]
})
function startDaily() {
  const first = plan.value[0]
  void router.push(first ? first.route : '/review')
}
</script>

<template>
  <section>
    <div class="row spread">
      <h1>{{ L('Today', '今天') }} · {{ new Date().toLocaleDateString() }}</h1>
      <button class="primary" data-testid="start-daily" @click="startDaily">▶ {{ L('Start today’s training', '一键开始今日训练') }}</button>
    </div>
    <div class="grid" data-testid="dashboard-stats">
      <div class="card"><div class="muted small">{{ L('Today', '今日学习') }}</div><div class="stat">{{ todayMinutes }} / {{ settings.s.dailyMinutes }} min</div><div class="progress"><i :style="{ width: Math.min(100, (todayMinutes / settings.s.dailyMinutes) * 100) + '%' }" /></div></div>
      <div class="card"><div class="muted small">{{ L('Total time', '累计学习') }}</div><div class="stat">{{ fmtMinutes(stats.totalMinutes) }}</div></div>
      <div class="card"><div class="muted small">{{ L('Streak', '连续学习') }}</div><div class="stat">{{ stats.streakDays }} {{ L('days', '天') }}</div></div>
      <div class="card"><div class="muted small">{{ L('Due for review', '待复习') }}</div><div class="stat">{{ stats.due }}</div></div>
      <div class="card"><div class="muted small">{{ L('Sentences mastered (L4+)', '已掌握句子 (L4+)') }}</div><div class="stat">{{ stats.sentencesMastered }}</div></div>
      <div class="card"><div class="muted small">{{ L('Active words (used)', '主动词汇') }}</div><div class="stat">{{ stats.activeWords }}</div></div>
      <div class="card"><div class="muted small">{{ L('Interview coverage', '面试题完成率') }}</div><div class="stat">{{ stats.interviewCompletion }}%</div></div>
      <div class="card"><div class="muted small">{{ L('Listening accuracy', '听力正确率') }}</div><div class="stat">{{ stats.listeningAccuracy === null ? L('not assessed', '未测评') : stats.listeningAccuracy + '%' }}</div></div>
    </div>

    <h2>{{ L('Today’s plan', '今日计划') }} ({{ settings.s.dailyMinutes }} min)</h2>
    <div class="grid" data-testid="daily-plan">
      <RouterLink v-for="b in plan" :key="b.id" :to="b.route" class="card" style="color: inherit">
        <div class="row spread"><strong>{{ t(b.title) }}</strong><span class="tag">{{ b.minutes }} min</span></div>
        <p class="small muted">{{ b.reason }}</p>
      </RouterLink>
    </div>

    <div class="card" style="margin-top: 1rem">
      <strong>{{ L('Recommended level', '建议难度') }}: Lv{{ level.level }}</strong>
      <span class="muted small"> ({{ L('current', '当前') }} Lv{{ settings.s.level }})</span>
      <ul class="small"><li v-for="r in level.reasons" :key="r">{{ r }}</li></ul>
      <button v-if="level.level !== settings.s.level" class="small" @click="settings.s.level = level.level">{{ L('Apply', '采用') }}</button>
    </div>

    <h2 v-if="recent.length">{{ L('Continue', '继续学习') }}</h2>
    <div class="grid">
      <RouterLink v-for="c in recent" :key="c!.id" :to="`/course/${c!.id}`" class="card" style="color: inherit">
        <strong>{{ t(c!.title) }}</strong>
        <div class="small muted">{{ c!.category }} · ≈{{ computedDurationMinutes(c!) }} min</div>
      </RouterLink>
    </div>

    <h2>{{ L('Library', '内容库') }}</h2>
    <div class="grid">
      <RouterLink v-for="m in counts" :key="m.to" :to="m.to" class="card" style="color: inherit">
        <div class="row spread"><span style="font-size: 1.5rem">{{ m.icon }}</span><span class="stat">{{ m.n }}</span></div>
        <div>{{ L(m.en, m.zh) }}</div>
      </RouterLink>
    </div>
  </section>
</template>

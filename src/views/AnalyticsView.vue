<script setup lang="ts">
import { computed } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { useContentStore } from '@/stores/content'
import { useI18n } from '@/composables/useI18n'
import { skillScores, dashboardStats } from '@/engines/AdaptiveLearningEngine'
import RadarChart from '@/components/RadarChart.vue'

const progress = useProgressStore()
const content = useContentStore()
const { L, lang } = useI18n()
const skills = computed(() => skillScores(progress.events, progress.list))
const axes = computed(() => skills.value.map((s) => ({ label: lang.value === 'en' ? s.en : s.zh, value: s.score })))
const stats = computed(() => dashboardStats(progress.events, progress.list, content.registry.questions.length))
const days = computed(() => {
  const out: Array<{ label: string; min: number }> = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - i)
    const start = d.getTime()
    const end = start + 86_400_000
    out.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, min: Math.round(progress.events.filter((e) => e.at >= start && e.at < end).reduce((n, e) => n + e.seconds, 0) / 60) })
  }
  return out
})
const maxMin = computed(() => Math.max(10, ...days.value.map((d) => d.min)))
const mastery = computed(() => [0, 1, 2, 3, 4, 5].map((lv) => progress.list.filter((p) => p.attempts > 0 && p.mastery === lv).length))
</script>

<template>
  <section>
    <h1>{{ L('Learning Analytics', '学习分析') }}</h1>
    <div class="grid wide">
      <div class="card col" style="align-items: center">
        <strong>{{ L('Skill radar', '能力雷达') }}</strong>
        <RadarChart :axes="axes" />
        <p class="small muted">{{ L('Skills without enough data show “未测评” (not assessed) — never a made-up score.', '数据不足的能力显示“未测评”，不会编造分数。') }}</p>
      </div>
      <div class="card">
        <strong>{{ L('How each score is calculated', '分数计算依据') }}</strong>
        <table class="small"><tbody>
          <tr v-for="s in skills" :key="s.key"><td>{{ lang === 'en' ? s.en : s.zh }}</td><td>{{ s.score ?? '未测评' }}</td><td class="muted">{{ s.basis }} ({{ s.samples }})</td></tr>
        </tbody></table>
      </div>
    </div>
    <div class="card" style="margin-top: 0.8rem">
      <strong>{{ L('Minutes per day (last 14 days)', '每日学习分钟（近 14 天）') }}</strong>
      <svg viewBox="0 0 700 180" style="width: 100%; height: auto" role="img" aria-label="minutes per day">
        <g v-for="(d, i) in days" :key="d.label">
          <rect :x="i * 50 + 10" :y="150 - (d.min / maxMin) * 130" width="32" :height="(d.min / maxMin) * 130" fill="var(--accent)" rx="4" />
          <text :x="i * 50 + 26" y="168" font-size="10" text-anchor="middle" fill="var(--muted)">{{ d.label }}</text>
          <text v-if="d.min" :x="i * 50 + 26" :y="145 - (d.min / maxMin) * 130" font-size="10" text-anchor="middle" fill="var(--text)">{{ d.min }}</text>
        </g>
      </svg>
    </div>
    <div class="grid" style="margin-top: 0.8rem">
      <div class="card"><strong>{{ L('Mastery distribution', '掌握度分布') }}</strong><div v-for="(n, lv) in mastery" :key="lv" class="row small"><span style="width: 30px">L{{ lv }}</span><div class="progress" style="flex: 1"><i :style="{ width: (n / Math.max(1, ...mastery)) * 100 + '%' }" /></div><span>{{ n }}</span></div></div>
      <div class="card"><strong>{{ L('Totals', '总计') }}</strong><p class="small">{{ L('Events', '学习事件') }}: {{ progress.events.length }} · {{ L('Speaking sessions', '口语练习') }}: {{ stats.speakingSessions }} · {{ L('Courses studied', '学过的课程') }}: {{ stats.coursesStudied }}</p></div>
    </div>
  </section>
</template>

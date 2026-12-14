<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useI18n } from '@/composables/useI18n'
import { db, type RecordingRow } from '@/db'
import RecorderPanel from '@/components/RecorderPanel.vue'

const content = useContentStore()
const { t, L } = useI18n()

const builtIn = [
  { id: 'free-week', en: 'Describe what you worked on this week and what you will do next week.', zh: '描述你本周的工作和下周计划。', keywords: ['this week', 'next week', 'finished', 'blocked'] },
  { id: 'free-incident', en: 'Explain a production problem you solved: symptom, cause, fix, prevention.', zh: '讲一个你解决过的生产问题：症状、原因、修复、预防。', keywords: ['impact', 'root cause', 'fix', 'prevent'] },
  { id: 'free-architecture', en: 'Explain the architecture of a system you know well to a new team member.', zh: '向新同事讲解你熟悉的一个系统架构。', keywords: ['load balancer', 'database', 'network', 'availability'] },
  { id: 'free-opinion', en: 'Managed services or self-hosted? Give your opinion with one example.', zh: '托管服务还是自建？给出观点和一个例子。', keywords: ['trade-off', 'cost', 'overhead', 'in my experience'] },
  { id: 'free-why', en: 'Why do you want to work at an international company?', zh: '你为什么想去外企工作？', keywords: ['global', 'grow', 'contribute', 'team'] },
]
const fromCourses = computed(() =>
  content.courses.flatMap((c) => c.speakingExercises.filter((e) => e.type === 'free-answer' || e.type === 'report' || e.type === 'summary').map((e) => ({ id: e.id, en: e.prompt.en, zh: e.prompt.zh, keywords: e.hints.filter((h) => h.split(' ').length <= 3), courseId: c.id }))),
)
const topics = computed(() => [...builtIn.map((b) => ({ ...b, courseId: undefined as string | undefined })), ...fromCourses.value])
const sel = ref(0)
const topic = computed(() => topics.value[sel.value])

const recordings = ref<RecordingRow[]>([])
async function load() {
  recordings.value = await db.recordings.orderBy('createdAt').reverse().limit(30).toArray()
}
async function remove(id?: number) {
  if (id === undefined) return
  await db.recordings.delete(id)
  await load()
}
const urlFor = (r: RecordingRow) => URL.createObjectURL(r.blob)
onMounted(load)
</script>

<template>
  <section>
    <h1>{{ L('Speaking Studio', '口语工作室') }}</h1>
    <p class="notice small">
      {{ L('Recordings stay on this device. Analysis is based on the transcript (words, fluency, keywords). No pronunciation score is shown because no pronunciation engine is installed.', '录音只保存在本机。分析基于转写文本（用词、流利度、关键词）。由于未安装发音评测引擎，不显示发音分数。') }}
    </p>
    <div class="row" style="margin: 0.6rem 0">
      <select v-model.number="sel" data-testid="topic-select" style="max-width: 100%"><option v-for="(tp, i) in topics" :key="tp.id" :value="i">{{ t(tp).slice(0, 110) }}</option></select>
    </div>
    <div v-if="topic" class="card col">
      <p class="big-en" style="font-size: 1.3rem">{{ topic.en }}</p>
      <p class="zh">{{ topic.zh }}</p>
      <RecorderPanel :key="topic.id" :ref-id="topic.id" :course-id="topic.courseId" kind="free" :task="topic.en" :keywords="topic.keywords" @analysed="load" />
    </div>
    <h2>{{ L('My recordings (local)', '我的录音（本机）') }}</h2>
    <p v-if="!recordings.length" class="muted small">{{ L('No saved recordings. Use “Keep on this device” after recording.', '还没有保存的录音。录音后点“保存到本机”。') }}</p>
    <div v-for="r in recordings" :key="r.id" class="card row">
      <span class="small muted">{{ new Date(r.createdAt).toLocaleString() }} · {{ Math.round(r.durationMs / 1000) }}s</span>
      <audio :src="urlFor(r)" controls style="height: 34px" />
      <span class="small" style="flex: 1">{{ r.transcript?.slice(0, 160) }}</span>
      <button class="small danger" @click="remove(r.id)">{{ L('Delete', '删除') }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'
import { sayOnce, stopSpeaking, voiceOptions } from '@/services'
import { InterviewCategory, JobRole, type InterviewQuestion } from '@/types/schema'
import RecorderPanel from '@/components/RecorderPanel.vue'
import SpeakButton from '@/components/SpeakButton.vue'
import MasteryBadge from '@/components/MasteryBadge.vue'
import Avatar from '@/components/Avatar.vue'

const content = useContentStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const { L } = useI18n()

const tab = ref<'bank' | 'mock' | 'jd'>('bank')
const cat = ref('')
const role = ref('')
const diff = ref(0)
const q = ref('')
const onlyWeak = ref(false)
const selectedId = ref<string | null>(null)
const level = ref<'basic' | 'standard' | 'advanced'>('standard')

const all = computed(() => content.registry.questions)
const filtered = computed(() =>
  all.value.filter(({ question: x }) => {
    if (cat.value && x.category !== cat.value) return false
    if (role.value && !x.roles.includes(role.value as never)) return false
    if (diff.value && x.difficulty !== diff.value) return false
    if (onlyWeak.value && !progress.get(x.id)?.mistake) return false
    if (q.value && !`${x.question} ${x.zh}`.toLowerCase().includes(q.value.toLowerCase())) return false
    return true
  }),
)
const sel = computed(() => all.value.find((x) => x.question.id === selectedId.value))
const interviewer = computed(() => content.character('interviewer'))

function ask(x: InterviewQuestion) {
  void sayOnce(x.question, settings.s, voiceOptions(interviewer.value, 'en'))
}
async function grade(x: InterviewQuestion, g: 'again' | 'hard' | 'good' | 'easy', courseId: string) {
  await progress.grade(x.id, 'interview', g, courseId)
  if (g === 'again') await progress.toggle(x.id, 'interview', 'mistake', courseId, true)
  await progress.log({ type: 'review', refId: x.id, courseId, correct: g !== 'again', meta: { grade: g } })
}
async function answered(x: InterviewQuestion, courseId: string, score: number | null) {
  await progress.log({ type: 'interview-answer', refId: x.id, courseId, score: score ?? undefined, seconds: 60 })
  await progress.evidence(x.id, 'interview', score !== null && score >= 60 ? 'used' : 'recalled', courseId)
}

/* ---------------- mock interview ---------------- */
const mockMinutes = ref(15)
const mockRole = ref('')
const mockList = ref<Array<{ question: InterviewQuestion; courseId: string }>>([])
const mockIdx = ref(-1)
const timeLeft = ref(0)
let timer = 0
const perQuestion = 3.5 // minutes incl. follow-up discussion
function startMock() {
  const pool = all.value.filter(({ question: x }) => !mockRole.value || x.roles.includes(mockRole.value as never))
  const hr = pool.filter((p) => p.question.category === 'hr').slice(0, 2)
  const rest = pool.filter((p) => p.question.category !== 'hr').sort(() => Math.random() - 0.5)
  const n = Math.max(3, Math.round(mockMinutes.value / perQuestion))
  mockList.value = [...hr, ...rest].slice(0, n).map((p) => ({ question: p.question, courseId: p.course.id }))
  mockIdx.value = 0
  runQuestion()
}
function runQuestion() {
  const cur = mockList.value[mockIdx.value]
  if (!cur) return
  ask(cur.question)
  timeLeft.value = settings.s.playback.answerSeconds * 2
  clearInterval(timer)
  timer = window.setInterval(() => {
    timeLeft.value = Math.max(0, timeLeft.value - 1)
    if (timeLeft.value === 0) clearInterval(timer)
  }, 1000)
}
function nextMock() {
  stopSpeaking()
  mockIdx.value++
  if (mockIdx.value < mockList.value.length) runQuestion()
  else clearInterval(timer)
}
onBeforeUnmount(() => clearInterval(timer))

/* ---------------- JD import (local only) ---------------- */
const jdTitle = ref('')
const jdText = ref('')
const jdMatches = computed(() => {
  const text = jdText.value.toLowerCase()
  if (text.length < 30) return []
  return all.value
    .map((p) => {
      const terms = [...p.question.vocabulary.map((v) => v.term), ...p.course.tags]
      const hits = [...new Set(terms.filter((tm) => tm.length > 2 && text.includes(tm.toLowerCase())))]
      return { ...p, hits }
    })
    .filter((p) => p.hits.length)
    .sort((a, b) => b.hits.length - a.hits.length)
    .slice(0, 15)
})
function saveJd() {
  if (!jdText.value.trim()) return
  settings.profile.jobDescriptions.push({ id: `jd-${Date.now()}`, title: jdTitle.value || 'Job description', text: jdText.value })
}
const jdPrompt = computed(
  () => `You are preparing a senior IT engineer for an English-language interview at an international company.
Read the job description below and write 10 likely interview questions as a JSON course that follows the IT English Immersion Studio course schema (schemas/course.schema.json, courseType "interview-set", category "interview").
For each question give answers.basic / standard / advanced, an experienceTemplate with [bracketed] slots (do NOT invent the candidate's experience), explanation.zh, vocabulary, mistakes and 2 followUps.
Do not include company names, internal system names or personal data. Output JSON only.

JOB DESCRIPTION:
${jdText.value.slice(0, 8000)}`,
)
async function copyJdPrompt() {
  await navigator.clipboard?.writeText(jdPrompt.value).catch(() => undefined)
}
</script>

<template>
  <section>
    <h1>{{ L('Interview Center', '面试中心') }}</h1>
    <div class="tabs">
      <button :class="{ active: tab === 'bank' }" @click="tab = 'bank'">{{ L('Question bank', '题库') }} ({{ all.length }})</button>
      <button :class="{ active: tab === 'mock' }" data-testid="tab-mock" @click="tab = 'mock'">{{ L('Mock interview', '模拟面试') }}</button>
      <button :class="{ active: tab === 'jd' }" @click="tab = 'jd'">{{ L('Job description', '职位描述') }}</button>
    </div>

    <div v-if="tab === 'bank'">
      <div class="row" style="margin-bottom: 0.6rem">
        <input v-model="q" type="search" :placeholder="L('Search questions', '搜索题目')" />
        <select v-model="cat" data-testid="filter-category"><option value="">{{ L('All categories', '全部类别') }}</option><option v-for="c in InterviewCategory.options" :key="c" :value="c">{{ c }}</option></select>
        <select v-model="role"><option value="">{{ L('All roles', '全部岗位') }}</option><option v-for="r in JobRole.options" :key="r" :value="r">{{ r }}</option></select>
        <select v-model.number="diff"><option :value="0">{{ L('All levels', '全部难度') }}</option><option v-for="n in 5" :key="n" :value="n">Lv{{ n }}</option></select>
        <label class="small"><input v-model="onlyWeak" type="checkbox" /> {{ L('Weak only', '只看错题') }}</label>
        <span class="small muted" data-testid="question-count">{{ filtered.length }}</span>
      </div>
      <div class="grid wide" style="align-items: start">
        <div class="col" style="max-height: 75vh; overflow: auto">
          <button
            v-for="p in filtered" :key="p.question.id" class="small" style="justify-content: space-between; text-align: left"
            :class="{ active: selectedId === p.question.id }" :data-question="p.question.id" @click="selectedId = p.question.id"
          >
            <span>{{ p.question.question }}</span>
            <span class="row"><span class="tag">{{ p.question.category }}</span><MasteryBadge :item-id="p.question.id" /></span>
          </button>
        </div>
        <div v-if="sel" class="card col" data-testid="question-detail">
          <div class="row"><Avatar :character="interviewer" :size="48" /><div><p class="en"><strong>{{ sel.question.question }}</strong></p><p class="zh small">{{ sel.question.zh }}</p></div></div>
          <div class="row small">
            <button class="small" @click="ask(sel.question)">🔊 {{ L('Ask me', '提问') }}</button>
            <span class="tag">{{ sel.question.method }}</span><span class="tag">Lv{{ sel.question.difficulty }}</span>
            <span v-for="r in sel.question.roles" :key="r" class="tag">{{ r }}</span>
          </div>
          <div class="tabs small">
            <button v-for="lv in ['basic', 'standard', 'advanced'] as const" :key="lv" class="small" :class="{ active: level === lv }" @click="level = lv">{{ lv }}</button>
          </div>
          <p class="en" data-testid="answer">{{ sel.question.answers[level] }} <SpeakButton :text="sel.question.answers[level]" /></p>
          <details><summary class="small">{{ L('Your experience template', '个人经历模板') }}</summary><pre class="small">{{ sel.question.experienceTemplate }}</pre><p class="small muted">{{ L('Fill the [brackets] with your real experience only.', '只用你的真实经历填写 [方括号]。') }}</p></details>
          <details><summary class="small">{{ L('Explanation', '讲解') }}</summary><p class="small">{{ sel.question.explanation.zh }}</p><p v-if="sel.question.explanation.en" class="small">{{ sel.question.explanation.en }}</p></details>
          <p class="small">{{ sel.question.vocabulary.map((v) => `${v.term} = ${v.zh}`).join(' · ') }}</p>
          <table v-if="sel.question.mistakes.length" class="small"><tbody><tr v-for="(m, i) in sel.question.mistakes" :key="i"><td class="diff-missing">{{ m.wrong }}</td><td>{{ m.right }}</td></tr></tbody></table>
          <details v-if="sel.question.followUps.length"><summary class="small">{{ L('Follow-up questions', '追问') }} ({{ sel.question.followUps.length }})</summary>
            <div v-for="f in sel.question.followUps" :key="f.id" class="small" style="margin: 0.4rem 0"><strong>{{ f.q }}</strong><br />{{ f.a }}</div>
          </details>
          <RouterLink v-if="sel.question.diagramCourseId" :to="`/course/${sel.question.diagramCourseId}`" class="small">🧩 {{ L('Open the architecture model', '打开架构模型') }}</RouterLink>
          <RecorderPanel :key="sel.question.id" :ref-id="sel.question.id" :course-id="sel.course.id" kind="interview" task="Answer an interview question" :question="sel.question.question" :keywords="sel.question.vocabulary.map((v) => v.term)" @analysed="(s) => answered(sel!.question, sel!.course.id, s)" />
          <div class="row small">
            {{ L('How did it go?', '回答得如何？') }}
            <button class="small" @click="grade(sel.question, 'again', sel.course.id)">{{ L('Again', '不会') }}</button>
            <button class="small" @click="grade(sel.question, 'hard', sel.course.id)">{{ L('Hard', '困难') }}</button>
            <button class="small" @click="grade(sel.question, 'good', sel.course.id)">{{ L('Good', '良好') }}</button>
            <button class="small" @click="grade(sel.question, 'easy', sel.course.id)">{{ L('Easy', '简单') }}</button>
          </div>
        </div>
        <p v-else class="muted">{{ L('Select a question.', '请选择题目。') }}</p>
      </div>
    </div>

    <div v-else-if="tab === 'mock'" class="col">
      <div v-if="mockIdx < 0 || mockIdx >= mockList.length" class="card col">
        <p v-if="mockIdx >= mockList.length && mockList.length" class="notice info">{{ L('Mock interview finished. Review your weak questions in the bank or the Review Center.', '模拟面试结束。可在题库或复习中心复习弱项。') }}</p>
        <div class="row">
          <span>{{ L('Duration', '时长') }}:</span>
          <button v-for="m in [15, 30, 45, 60]" :key="m" class="small" :class="{ active: mockMinutes === m }" @click="mockMinutes = m">{{ m }} min</button>
          <select v-model="mockRole"><option value="">{{ L('Any role', '任意岗位') }}</option><option v-for="r in JobRole.options" :key="r" :value="r">{{ r }}</option></select>
          <button class="primary" data-testid="mock-start" @click="startMock">▶ {{ L('Start', '开始') }}</button>
        </div>
        <p class="small muted">≈{{ Math.max(3, Math.round(mockMinutes / perQuestion)) }} {{ L('questions', '道题') }}</p>
      </div>
      <div v-else class="card col" data-testid="mock-running">
        <div class="row spread"><span class="tag">{{ mockIdx + 1 }} / {{ mockList.length }}</span><span class="tag" :class="{ bad: timeLeft === 0 }">⏱ {{ timeLeft }}s</span></div>
        <div class="row"><Avatar :character="interviewer" :size="56" /><p class="big-en">{{ mockList[mockIdx].question.question }}</p></div>
        <RecorderPanel :key="mockList[mockIdx].question.id" :ref-id="mockList[mockIdx].question.id" :course-id="mockList[mockIdx].courseId" kind="interview" task="Mock interview answer" :question="mockList[mockIdx].question.question" :keywords="mockList[mockIdx].question.vocabulary.map((v) => v.term)" @analysed="(s) => answered(mockList[mockIdx].question, mockList[mockIdx].courseId, s)" />
        <div class="row">
          <button class="small" @click="ask(mockList[mockIdx].question)">🔁 {{ L('Repeat question', '重复问题') }}</button>
          <button class="primary" data-testid="mock-next" @click="nextMock">{{ L('Next question', '下一题') }} →</button>
        </div>
      </div>
    </div>

    <div v-else class="col">
      <p class="notice small">{{ L('The job description stays in this browser (IndexedDB). It is never uploaded.', '职位描述只保存在本浏览器（IndexedDB），不会上传。') }}</p>
      <input v-model="jdTitle" :placeholder="L('Title (e.g. Cloud Engineer)', '标题（如 Cloud Engineer）')" />
      <textarea v-model="jdText" data-testid="jd-text" :placeholder="L('Paste the job description', '粘贴职位描述')" />
      <div class="row"><button class="small" @click="saveJd">💾 {{ L('Save locally', '本地保存') }}</button><button class="small" @click="copyJdPrompt">📋 {{ L('Copy ChatGPT prompt for tailored questions', '复制生成定制题目的 ChatGPT 提示词') }}</button></div>
      <div v-if="jdMatches.length" class="card">
        <strong>{{ L('Most relevant questions', '最相关的题目') }}</strong>
        <div v-for="m in jdMatches" :key="m.question.id" class="row small" style="margin: 0.2rem 0">
          <a href="#" @click.prevent="selectedId = m.question.id; tab = 'bank'">{{ m.question.question }}</a>
          <span v-for="h in m.hits" :key="h" class="tag">{{ h }}</span>
        </div>
      </div>
      <div v-for="jd in settings.profile.jobDescriptions" :key="jd.id" class="row small">📄 {{ jd.title }} <button class="small ghost" @click="jdText = jd.text; jdTitle = jd.title">{{ L('Load', '载入') }}</button></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'
import { sayOnce, voiceOptions } from '@/services'
import { keywordCoverage } from '@/engines/SpeakingAnalysis'
import type { RoleplayTask } from '@/types/schema'
import Avatar from '@/components/Avatar.vue'

const content = useContentStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const { t, L } = useI18n()

const tasks = computed(() => content.courses.flatMap((c) => c.roleplayTasks.map((task) => ({ task, course: c }))))
const sel = ref(0)
const cur = computed(() => tasks.value[sel.value])
const turn = ref(0)
const answer = ref('')
const history = ref<Array<{ who: 'partner' | 'you'; text: string }>>([])
const result = ref<ReturnType<typeof keywordCoverage> | null>(null)
const followUp = ref('')

function reset() {
  turn.value = 0
  answer.value = ''
  history.value = []
  result.value = null
  followUp.value = ''
}
function partnerSay(task: RoleplayTask, text: string) {
  history.value.push({ who: 'partner', text })
  void sayOnce(text, settings.s, voiceOptions(content.character(task.partner), 'en'))
}
function begin() {
  reset()
  const c = cur.value
  if (c) partnerSay(c.task, c.task.turns[0].partnerSays)
}
async function submit() {
  const c = cur.value
  if (!c || !answer.value.trim()) return
  const tn = c.task.turns[turn.value]
  history.value.push({ who: 'you', text: answer.value })
  result.value = keywordCoverage(answer.value, tn.expectedKeywords)
  const branch = tn.branches?.find((b) => answer.value.toLowerCase().includes(b.ifKeyword.toLowerCase()))
  followUp.value = branch?.partnerFollowUp ?? ''
  await progress.log({ type: 'speaking', refId: tn.id, courseId: c.course.id, score: Math.round(result.value.ratio * 100), seconds: 45, meta: { kind: 'roleplay', basis: 'keyword-coverage' } })
}
function next() {
  const c = cur.value
  if (!c) return
  if (followUp.value) partnerSay(c.task, followUp.value)
  turn.value++
  answer.value = ''
  result.value = null
  followUp.value = ''
  const tn = c.task.turns[turn.value]
  if (tn) partnerSay(c.task, tn.partnerSays)
}

const chatPrompt = computed(() => {
  const c = cur.value
  if (!c) return ''
  const p = content.character(c.task.partner)
  return `Let's do an English role-play for IT workplace practice.
You are ${p?.name ?? 'my colleague'}, ${p?.role ?? 'a colleague'} at an international IT company. Speaking style: ${p?.speakingStyle ?? 'professional and friendly'}.
I am ${c.task.learnerRole}. Scenario goal: ${c.task.goal.en}
Rules: speak naturally at level ${settings.s.level}/5, one turn at a time, ask realistic follow-up questions, and stay in character.
After 8 turns, step out of character and give feedback as JSON: {"schema":"iteis-feedback/1","scores":{"grammar":0-5,"vocabulary":0-5,"fluency":0-5,"professionalism":0-5},"original":"","corrected":"","natural":"","professional":"","keyErrors":[{"wrong":"","right":"","why":""}],"recommendedVocabulary":[],"recommendedCollocations":[],"nextPractice":[]}.
Start now with your first line.`
})
async function copyPrompt() {
  await navigator.clipboard?.writeText(chatPrompt.value).catch(() => undefined)
}
</script>

<template>
  <section>
    <h1>{{ L('AI Roleplay', 'AI 角色扮演') }}</h1>
    <p class="muted small">{{ L('Offline dialogue trees (free, no API) — or copy a ready-made prompt to practise freely with ChatGPT.', '离线对话树（免费，无需 API）——或复制现成提示词，用 ChatGPT 自由练习。') }}</p>
    <div class="row" style="margin: 0.6rem 0">
      <select v-model.number="sel" data-testid="roleplay-select" @change="reset"><option v-for="(x, i) in tasks" :key="x.task.id" :value="i">{{ t(x.task.title) }}</option></select>
      <button class="primary" data-testid="roleplay-start" @click="begin">▶ {{ L('Start', '开始') }}</button>
      <button class="small" @click="copyPrompt">📋 {{ L('Copy ChatGPT role-play prompt', '复制 ChatGPT 角色扮演提示词') }}</button>
    </div>
    <div v-if="cur" class="card col">
      <div class="row"><Avatar :character="content.character(cur.task.partner)" :size="52" /><div><strong>{{ content.character(cur.task.partner)?.name }}</strong> · <span class="muted small">{{ content.character(cur.task.partner)?.role }}</span><br /><span class="small">{{ L('You are', '你的角色') }}: {{ cur.task.learnerRole }} · {{ t(cur.task.goal) }}</span></div></div>
      <div v-for="(h, i) in history" :key="i" class="row" :style="{ justifyContent: h.who === 'you' ? 'flex-end' : 'flex-start' }">
        <div class="card" style="max-width: 80%; padding: 0.5rem 0.8rem" :style="h.who === 'you' ? { background: 'var(--card2)' } : {}">{{ h.text }}</div>
      </div>
      <template v-if="history.length && cur.task.turns[turn]">
        <textarea v-model="answer" data-testid="roleplay-answer" :placeholder="L('Say your reply aloud, then type it here', '先说出回复，再输入这里')" />
        <div class="row"><button class="primary" :disabled="!answer.trim() || !!result" @click="submit">{{ L('Reply', '回复') }}</button><button v-if="result" @click="next">{{ L('Continue', '继续') }} →</button></div>
        <div v-if="result" class="small">
          {{ L('Expected ideas', '期望要点') }}: <span v-for="k in result.hit" :key="k" class="tag ok">{{ k }}</span><span v-for="k in result.missed" :key="k" class="tag warn">{{ k }}</span>
          <details><summary>{{ L('Sample answer', '参考回答') }}</summary><p>{{ cur.task.turns[turn].sampleAnswer }}</p></details>
        </div>
      </template>
      <p v-else-if="history.length" class="notice info">{{ L('Role-play complete. Try again at a higher level, or continue freely with ChatGPT.', '角色扮演完成。可提高难度再练，或用 ChatGPT 继续自由对话。') }}</p>
    </div>
    <details class="card" style="margin-top: 0.8rem"><summary class="small">{{ L('Prompt preview', '提示词预览') }}</summary><pre class="small">{{ chatPrompt }}</pre></details>
  </section>
</template>

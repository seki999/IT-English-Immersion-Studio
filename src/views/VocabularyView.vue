<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { normalizeWords } from '@/engines/SpeakingAnalysis'
import SpeakButton from '@/components/SpeakButton.vue'
import MasteryBadge from '@/components/MasteryBadge.vue'

const content = useContentStore()
const progress = useProgressStore()
const route = useRoute()
const { t, L } = useI18n()
const mode = ref<'browse' | 'recall' | 'use'>(route.query.mode === 'recall' ? 'recall' : 'browse')
const setId = ref('')
const q = ref('')

const sets = computed(() => content.courses.filter((c) => c.vocabulary.length))
const words = computed(() =>
  [...content.registry.vocabulary.values()].filter(
    ({ entry, course }) => (!setId.value || course.id === setId.value) && (!q.value || `${entry.word} ${entry.zh}`.toLowerCase().includes(q.value.toLowerCase())),
  ),
)
const collocations = computed(() => [...content.registry.collocations.values()].filter(({ course }) => !setId.value || course.id === setId.value))

/* recall: Chinese → English collocation */
const deck = computed(() => {
  const now = Date.now()
  return collocations.value
    .map((c) => ({ ...c, p: progress.get(c.collocation.id) }))
    .sort((a, b) => (a.p?.dueAt ?? 0) - (b.p?.dueAt ?? 0) || (a.p?.mastery ?? 0) - (b.p?.mastery ?? 0))
    .filter((c) => !c.p?.hidden && (!c.p || c.p.dueAt <= now || c.p.mastery < 3))
})
const idx = ref(0)
const card = computed(() => deck.value[idx.value % Math.max(1, deck.value.length)])
const typed = ref('')
const revealed = ref(false)
const typedOk = computed(() => !!card.value && normalizeWords(typed.value).join(' ') === normalizeWords(card.value.collocation.phrase).join(' '))
async function gradeCard(g: 'again' | 'hard' | 'good' | 'easy') {
  const c = card.value
  if (!c) return
  await progress.grade(c.collocation.id, 'collocation', g, c.course.id)
  if (g !== 'again') await progress.evidence(c.collocation.id, 'collocation', 'recalled', c.course.id)
  await progress.log({ type: 'review', refId: c.collocation.id, courseId: c.course.id, correct: g !== 'again', seconds: 10, meta: { kind: 'vocab-recall' } })
  typed.value = ''
  revealed.value = false
  idx.value++
}

/* use: write a sentence with the word */
const useIdx = ref(0)
const useWord = computed(() => words.value[useIdx.value % Math.max(1, words.value.length)])
const sentence = ref('')
const useResult = ref<'' | 'ok' | 'missing'>('')
async function checkUse() {
  const w = useWord.value
  if (!w) return
  const stems = normalizeWords(w.entry.word).map((x) => x.slice(0, Math.max(3, x.length - 2)))
  const said = normalizeWords(sentence.value)
  const ok = stems.every((s) => said.some((x) => x.startsWith(s))) && said.length >= 5
  useResult.value = ok ? 'ok' : 'missing'
  if (ok) {
    await progress.evidence(w.entry.id, 'word', 'used', w.course.id)
    await progress.log({ type: 'study', refId: w.entry.id, courseId: w.course.id, seconds: 30, meta: { kind: 'vocab-use' } })
  }
}
</script>

<template>
  <section>
    <h1>{{ L('Active Vocabulary', '主动词汇') }}</h1>
    <p class="muted small">{{ L('Mastery 0–5: recognised → understood → recalled → used → free use. Level 5 only comes from free speaking, never automatically.', '掌握度 0–5：认出→听懂→回忆→使用→自由运用。5 级只能通过自由口语获得，不会自动标记。') }}</p>
    <div class="row" style="margin: 0.6rem 0">
      <div class="tabs" style="margin: 0; border: none">
        <button :class="{ active: mode === 'browse' }" @click="mode = 'browse'">{{ L('Browse', '浏览') }}</button>
        <button :class="{ active: mode === 'recall' }" data-testid="vocab-recall" @click="mode = 'recall'">{{ L('Recall', '回忆') }}</button>
        <button :class="{ active: mode === 'use' }" @click="mode = 'use'">{{ L('Use it', '造句') }}</button>
      </div>
      <select v-model="setId"><option value="">{{ L('All sets', '全部词组') }}</option><option v-for="s in sets" :key="s.id" :value="s.id">{{ t(s.title) }}</option></select>
      <span class="small muted">{{ words.length }} {{ L('words', '词') }} · {{ collocations.length }} {{ L('collocations', '搭配') }}</span>
    </div>

    <div v-if="mode === 'browse'" class="col">
      <input v-model="q" type="search" :placeholder="L('Filter words', '筛选单词')" />
      <details v-for="{ entry: w, course } in words" :key="w.id" class="card" :data-word="w.id">
        <summary class="row spread">
          <span><strong class="en">{{ w.word }}</strong> <span class="muted small">{{ w.pos }} · UK {{ w.ipaUk }} · US {{ w.ipaUs }}</span> — {{ w.zh }}</span>
          <MasteryBadge :item-id="w.id" />
        </summary>
        <div class="row"><SpeakButton :text="w.word" label="US" /><span class="small muted">{{ t(course.title) }}</span></div>
        <p v-if="w.itMeaning" class="small">{{ t(w.itMeaning) }}</p>
        <div v-for="c in w.collocations" :key="c.id" style="margin: 0.35rem 0">
          <SpeakButton :text="c.phrase" /> <strong>{{ c.phrase }}</strong> <span class="muted">{{ c.zh }}</span>
          <div v-if="c.example" class="small">{{ c.example }} <span class="muted">{{ c.exampleZh }}</span></div>
        </div>
        <p v-for="(e, i) in w.examples" :key="i" class="small">📝 {{ e.en }} <span class="muted">{{ e.zh }}</span></p>
        <p v-for="(e, i) in w.commonErrors" :key="'e' + i" class="small"><span class="diff-missing">{{ e.wrong }}</span> → {{ e.right }} <span class="muted">{{ e.note }}</span></p>
        <p v-if="w.synonyms.length" class="small muted">≈ {{ w.synonyms.join(', ') }}</p>
      </details>
    </div>

    <div v-else-if="mode === 'recall'" class="card col" data-testid="recall-card">
      <template v-if="card">
        <div class="row spread"><span class="tag">{{ idx + 1 }} / {{ deck.length }}</span><MasteryBadge :item-id="card.collocation.id" /></div>
        <p class="big-zh">{{ card.collocation.zh }}</p>
        <p v-if="card.collocation.exampleZh" class="small muted">{{ card.collocation.exampleZh }}</p>
        <input v-model="typed" :placeholder="L('Say it aloud, then type the English', '先说出来，再输入英文')" @keyup.enter="revealed = true" />
        <button v-if="!revealed" class="primary" @click="revealed = true">{{ L('Show answer', '显示答案') }}</button>
        <template v-else>
          <p class="big-en">{{ card.collocation.phrase }} <SpeakButton :text="card.collocation.phrase" /></p>
          <p v-if="typed" class="small" :style="{ color: typedOk ? 'var(--ok)' : 'var(--warn)' }">{{ typedOk ? L('Exact match', '完全正确') : L('Compare with your answer', '和你的答案对比一下') }}</p>
          <p v-if="card.collocation.example" class="small">{{ card.collocation.example }}</p>
          <div class="row">
            <button class="small" @click="gradeCard('again')">{{ L('Again', '不会') }}</button>
            <button class="small" @click="gradeCard('hard')">{{ L('Hard', '困难') }}</button>
            <button class="small" @click="gradeCard('good')">{{ L('Good', '良好') }}</button>
            <button class="small" @click="gradeCard('easy')">{{ L('Easy', '简单') }}</button>
          </div>
        </template>
      </template>
      <p v-else class="muted">{{ L('Nothing due. Great work!', '没有到期内容，做得好！') }}</p>
    </div>

    <div v-else class="card col">
      <template v-if="useWord">
        <p class="big-en">{{ useWord.entry.word }} <span class="muted small">{{ useWord.entry.zh }}</span></p>
        <p class="small muted">{{ L('Write (or say and type) a sentence about YOUR real work using this word.', '用这个词写（或说出并输入）一句关于你真实工作的句子。') }}</p>
        <p class="small">{{ L('Collocations', '搭配') }}: {{ useWord.entry.collocations.map((c) => c.phrase).join(' · ') }}</p>
        <textarea v-model="sentence" />
        <div class="row">
          <button class="primary" @click="checkUse">{{ L('Check', '检查') }}</button>
          <button class="small" @click="useIdx++; sentence = ''; useResult = ''">{{ L('Next word', '下一个') }}</button>
        </div>
        <p v-if="useResult === 'ok'" class="notice info">{{ L('Used in context — mastery raised to “used” (L4).', '已在语境中使用——掌握度提升到“使用”(L4)。') }}</p>
        <p v-if="useResult === 'missing'" class="notice">{{ L('Use the word in a full sentence (5+ words).', '请在完整句子中使用该词（至少 5 个词）。') }}</p>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Sentence } from '@/types/schema'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import SpeakButton from './SpeakButton.vue'
import MasteryBadge from './MasteryBadge.vue'
import SmartImage from './SmartImage.vue'
import RecorderPanel from './RecorderPanel.vue'

/** Seven-layer sentence engine: listen → chunks → words → grammar → variations → scenario → output. */
const props = defineProps<{ sentence: Sentence; courseId: string; speaker?: string }>()
const progress = useProgressStore()
const { t, L } = useI18n()
const layer = ref(1)
const showZh = ref(true)
const s = computed(() => props.sentence)
const fav = computed(() => progress.get(s.value.id)?.favorite ?? false)

const layers = computed(() => [
  { n: 1, en: 'Listen', zh: '整句听' },
  { n: 2, en: 'Chunks', zh: '意群' },
  { n: 3, en: 'Words', zh: '词汇' },
  { n: 4, en: 'Grammar', zh: '语法' },
  { n: 5, en: 'Variations', zh: '替换' },
  { n: 6, en: 'Scenario', zh: '场景' },
  { n: 7, en: 'Output', zh: '输出' },
])

async function mark(ev: 'recognized' | 'understood' | 'recalled') {
  await progress.evidence(s.value.id, 'sentence', ev, props.courseId)
  await progress.log({ type: 'study', refId: s.value.id, courseId: props.courseId, seconds: 20, meta: { evidence: ev } })
}
</script>

<template>
  <div class="card sentence" :data-sentence="s.id">
    <div class="row spread">
      <div class="row">
        <SpeakButton :text="s.en" :speaker="speaker" />
        <MasteryBadge :item-id="s.id" />
        <span v-if="s.difficulty" class="tag">Lv{{ s.difficulty }}</span>
      </div>
      <div class="row">
        <button class="small ghost" :aria-pressed="fav" data-testid="fav-btn" @click="progress.toggle(s.id, 'sentence', 'favorite', courseId)">{{ fav ? '★' : '☆' }}</button>
        <button class="small ghost" :title="L('Mark as difficult', '标记为难点')" @click="progress.toggle(s.id, 'sentence', 'mistake', courseId, true)">⚑</button>
      </div>
    </div>
    <p class="en">{{ s.en }}</p>
    <p v-if="showZh" class="zh">{{ s.zh }}</p>
    <div class="tabs small">
      <button v-for="l in layers" :key="l.n" class="small" :class="{ active: layer === l.n }" @click="layer = l.n">{{ l.n }}. {{ L(l.en, l.zh) }}</button>
    </div>
    <div v-if="layer === 1" class="col">
      <label class="small"><input v-model="showZh" type="checkbox" /> {{ L('Show Chinese', '显示中文') }}</label>
      <SmartImage v-if="s.imageId" :image-id="s.imageId" />
    </div>
    <div v-else-if="layer === 2">
      <p v-if="s.chunks?.length"><span v-for="c in s.chunks" :key="c" class="chunk">{{ c }} <SpeakButton :text="c" /></span></p>
      <p v-if="s.linking?.length" class="small">{{ L('Linking', '连读') }}: {{ s.linking.join(' · ') }}</p>
      <p v-if="!s.chunks?.length && !s.linking?.length" class="muted small">{{ L('Listen and split the sentence into sense groups yourself.', '请自己听并划分意群。') }}</p>
    </div>
    <div v-else-if="layer === 3">
      <table v-if="s.words?.length"><tbody><tr v-for="w in s.words" :key="w.text"><td><strong>{{ w.text }}</strong> <SpeakButton :text="w.text" /></td><td>{{ w.zh }}</td><td class="muted small">{{ w.note }}</td></tr></tbody></table>
      <p v-else class="muted small">{{ L('No word notes for this sentence.', '本句没有词汇注释。') }}</p>
    </div>
    <div v-else-if="layer === 4">
      <p v-if="s.grammar">{{ t(s.grammar) }}</p>
      <p v-if="s.pattern"><span class="tag">pattern</span> {{ s.pattern }}</p>
      <p v-if="!s.grammar && !s.pattern" class="muted small">—</p>
    </div>
    <div v-else-if="layer === 5">
      <ul v-if="s.alternatives?.length"><li v-for="a in s.alternatives" :key="a">{{ a }} <SpeakButton :text="a" /></li></ul>
      <div v-for="sub in s.substitutions ?? []" :key="sub.slot" class="small"><strong>{{ sub.slot }}</strong>: {{ sub.options.join(' / ') }}</div>
      <p v-if="!s.alternatives?.length && !s.substitutions?.length" class="muted small">—</p>
    </div>
    <div v-else-if="layer === 6">
      <p v-if="s.scenario">{{ t(s.scenario) }}</p>
      <p v-else class="muted small">{{ L('Imagine where you would say this at work.', '想象你会在工作中哪个场景说这句话。') }}</p>
    </div>
    <div v-else-if="layer === 7" class="col">
      <p v-if="s.outputPrompt">{{ t(s.outputPrompt) }}</p>
      <p v-else>{{ L('Say this sentence from memory, then adapt it to your own work.', '凭记忆说出这句话，再改编成你自己的工作内容。') }}</p>
      <RecorderPanel :ref-id="s.id" :course-id="courseId" task="Repeat the sentence from memory" :reference="s.en" kind="sentence" />
    </div>
    <div class="row small" style="margin-top: 0.5rem">
      <span class="muted">{{ L('I can…', '我能…') }}</span>
      <button class="small" @click="mark('recognized')">{{ L('recognise it', '认出') }}</button>
      <button class="small" @click="mark('understood')">{{ L('understand it', '听懂') }}</button>
      <button class="small" @click="mark('recalled')">{{ L('recall it', '回忆出') }}</button>
    </div>
  </div>
</template>

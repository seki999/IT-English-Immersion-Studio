<script setup lang="ts">
import { computed, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useSettingsStore } from '@/stores/settings'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { useCustomPlay } from '@/composables/useCustomPlay'
import { countWords } from '@/engines/ContentEngine/registry'
import { JobRole } from '@/types/schema'
import RecorderPanel from '@/components/RecorderPanel.vue'
import SmartImage from '@/components/SmartImage.vue'
import SpeakButton from '@/components/SpeakButton.vue'

const content = useContentStore()
const settings = useSettingsStore()
const progress = useProgressStore()
const { t, L } = useI18n()
const { playLines } = useCustomPlay()

const course = computed(() => content.courses.find((c) => c.selfIntro))
const intro = computed(() => course.value?.selfIntro)
const role = ref<string>(settings.profile.targetRoles[0] ?? 'cloud-engineer')
const lengthId = ref('len-1m')
const stage = ref(0) // 0 full, 1 keywords, 2 first words, 3 blank
const showFill = ref(false)
const stages = [
  { en: 'Full script', zh: '完整稿' },
  { en: 'Keywords only', zh: '只看关键词' },
  { en: 'First words', zh: '只看开头' },
  { en: 'No script', zh: '无稿' },
]

const ph = computed(() => settings.profile.placeholders)
const fill = (text: string) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => ph.value[k]?.trim() || `[${intro.value?.placeholders.find((p) => p.key === k)?.label.en ?? k}]`)

const length = computed(() => intro.value?.lengths.find((l) => l.id === lengthId.value))
const parts = computed(() => {
  if (!intro.value || !length.value) return []
  return length.value.modules
    .map((key) => intro.value!.modules.find((m) => m.key === key))
    .filter((m) => !!m)
    .map((m) => {
      const v = m!.variants.find((x) => x.roles.includes(role.value as never)) ?? m!.variants.find((x) => x.roles.includes('all')) ?? m!.variants[0]
      return { module: m!, variant: v, en: fill(v.en), zh: fill(v.zh) }
    })
})
const script = computed(() => parts.value.map((p) => p.en).join(' '))
const words = computed(() => countWords(script.value))
const seconds = computed(() => Math.round((words.value / 140) * 60))
const missing = computed(() => (intro.value?.placeholders ?? []).filter((p) => !ph.value[p.key]?.trim() && script.value.includes(`[${p.label.en}]`)))

function view(p: { en: string; variant: { keywordsEn: string[] } }) {
  if (stage.value === 0) return p.en
  if (stage.value === 1) return p.variant.keywordsEn.join(' · ') || '…'
  if (stage.value === 2) return p.en.split(/(?<=[.!?])\s+/).map((s) => s.split(' ').slice(0, 3).join(' ') + ' …').join(' ')
  return ''
}
function playAll() {
  playLines(`Self-intro · ${length.value?.label}`, course.value!.id, parts.value.map((p) => ({ id: p.variant.id, en: p.en, zh: p.zh })))
}
async function practised(score: number | null) {
  if (score !== null && score >= 70) for (const p of parts.value) await progress.evidence(p.module.id, 'intro-module', stage.value >= 2 ? 'free' : 'used', course.value?.id)
}
</script>

<template>
  <section v-if="course && intro">
    <h1>{{ L('Self-introduction Center', '自我介绍中心') }}</h1>
    <p class="muted">{{ L('Build your own introduction from your real experience, then remove the script step by step.', '用你的真实经历组装自我介绍，再逐步撤掉稿子。') }}</p>
    <div class="notice info small">
      {{ L('Placeholders are filled only from your local profile. Nothing is invented: unfilled items stay as [brackets].', '占位符仅用你本地资料填充，不会编造经历：未填写的保持 [方括号]。') }}
    </div>
    <div class="row" style="margin: 0.8rem 0">
      <label>{{ L('Role', '岗位') }} <select v-model="role" data-testid="intro-role"><option v-for="r in JobRole.options" :key="r" :value="r">{{ r }}</option></select></label>
      <div class="row" data-testid="intro-lengths">
        <button v-for="l in intro.lengths" :key="l.id" class="small" :class="{ active: lengthId === l.id }" @click="lengthId = l.id">{{ l.label.split(' (')[0] }}</button>
      </div>
      <button class="small" @click="showFill = !showFill">✏️ {{ L('My details', '我的信息') }}</button>
    </div>
    <div v-if="showFill" class="card grid">
      <label v-for="p in intro.placeholders" :key="p.key" class="col" style="align-items: stretch">
        <span class="small">{{ t(p.label) }}</span>
        <input v-model="settings.profile.placeholders[p.key]" :placeholder="p.example ? `e.g. ${p.example}` : ''" />
      </label>
    </div>
    <div class="row">
      <span class="tag">{{ words }} words</span>
      <span class="tag" :class="{ warn: Math.abs(seconds - (length?.seconds ?? 0)) > (length?.seconds ?? 0) * 0.35 }">≈{{ seconds }}s / {{ L('target', '目标') }} {{ length?.seconds }}s</span>
      <span v-if="missing.length" class="tag warn">{{ missing.length }} {{ L('details not filled', '项信息未填') }}</span>
    </div>
    <div class="row" style="margin: 0.6rem 0">
      <button v-for="(s, i) in stages" :key="i" class="small" :class="{ active: stage === i }" :data-testid="`intro-stage-${i}`" @click="stage = i">{{ i + 1 }}. {{ L(s.en, s.zh) }}</button>
      <button class="primary small" data-testid="intro-play" @click="playAll">▶ {{ L('Listen to my intro', '听我的自我介绍') }}</button>
    </div>
    <div class="card col" data-testid="intro-script">
      <div v-for="p in parts" :key="p.module.id" class="row" style="align-items: flex-start">
        <div style="width: 120px; flex-shrink: 0" class="small muted">{{ t(p.module.title) }}</div>
        <div style="flex: 1">
          <p class="en">{{ view(p) }}<span v-if="stage === 3" class="muted">({{ L('say it without looking', '不看稿说出来') }})</span></p>
          <p v-if="stage === 0" class="zh small">{{ p.zh }}</p>
        </div>
        <SpeakButton :text="p.en" />
      </div>
    </div>
    <h2>{{ L('Record yourself', '录音练习') }}</h2>
    <RecorderPanel ref-id="self-intro" :course-id="course.id" kind="intro" task="Deliver my self-introduction" :reference="stage <= 1 ? script : undefined" :keywords="parts.flatMap((p) => p.variant.keywordsEn).slice(0, 14)" :role="role" @analysed="practised" />
    <h2>{{ L('Modules', '模块讲解') }}</h2>
    <div class="grid wide">
      <details v-for="m in intro.modules" :key="m.id" class="card">
        <summary><strong>{{ t(m.title) }}</strong></summary>
        <SmartImage v-if="m.imageId" :image-id="m.imageId" compact />
        <p v-if="m.chunks.length" class="small"><span v-for="ch in m.chunks" :key="ch" class="chunk">{{ ch }}</span></p>
        <p v-if="m.vocabulary.length" class="small">{{ m.vocabulary.map((v) => `${v.term} = ${v.zh}`).join(' · ') }}</p>
        <p v-if="m.grammar" class="small">{{ t(m.grammar) }}</p>
        <p v-if="m.usage" class="small muted">{{ t(m.usage) }}</p>
        <ul v-if="m.alternatives.length" class="small"><li v-for="a in m.alternatives" :key="a">{{ a }}</li></ul>
        <p v-if="m.followUps.length" class="small"><strong>{{ L('Likely follow-ups', '可能的追问') }}:</strong> {{ m.followUps.join(' / ') }}</p>
      </details>
    </div>
  </section>
  <p v-else class="muted">{{ L('No self-introduction course found.', '没有自我介绍课程。') }}</p>
</template>

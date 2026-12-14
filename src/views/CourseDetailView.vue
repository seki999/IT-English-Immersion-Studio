<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { usePlay } from '@/composables/usePlay'
import { computedDurationMinutes } from '@/engines/ContentEngine/registry'
import { PLAYBACK_MODES, type PlaybackMode } from '@/engines/PlaybackEngine/types'
import { sceneGraph } from '@/utils/scene'
import { sayOnce, voiceOptions } from '@/services'
import { useSettingsStore } from '@/stores/settings'
import SentenceLayers from '@/components/SentenceLayers.vue'
import SmartImage from '@/components/SmartImage.vue'
import SpeakButton from '@/components/SpeakButton.vue'
import ListeningQuiz from '@/components/ListeningQuiz.vue'
import RecorderPanel from '@/components/RecorderPanel.vue'
import SceneView from '@/components/SceneView.vue'
import Avatar from '@/components/Avatar.vue'
import MasteryBadge from '@/components/MasteryBadge.vue'

const props = defineProps<{ id: string }>()
const content = useContentStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const route = useRoute()
const { t, L, lang } = useI18n()
const { play } = usePlay()
const c = computed(() => content.course(props.id))
const tab = ref('overview')
const mode = ref<PlaybackMode>('en-zh-sub')
const selectedNode = ref<string | null>(null)
const scene = ref<InstanceType<typeof SceneView> | null>(null)
const flowStep = ref('')
const hideLines = ref<'none' | 'you' | 'all'>('none')

const tabs = computed(() => {
  const x = c.value
  if (!x) return []
  return [
    { id: 'overview', en: 'Overview', zh: '概览', show: true },
    { id: 'model', en: '3D model', zh: '3D 模型', show: !!x.scene3D },
    { id: 'sentences', en: `Sentences (${x.sentences.length})`, zh: `句子 (${x.sentences.length})`, show: x.sentences.length > 0 },
    { id: 'dialogues', en: 'Dialogues', zh: '对话', show: x.dialogues.length > 0 },
    { id: 'vocab', en: 'Vocabulary', zh: '词汇', show: x.vocabulary.length > 0 || x.collocations.length > 0 || x.patterns.length > 0 },
    { id: 'listening', en: 'Listening', zh: '听力', show: x.listeningTests.length > 0 },
    { id: 'speaking', en: 'Speaking', zh: '口语', show: x.speakingExercises.length > 0 || x.shadowingExercises.length > 0 },
  ].filter((tb) => tb.show)
})
const graph = computed(() => (c.value?.scene3D ? sceneGraph(c.value.scene3D, lang.value) : { nodes: [], edges: [] }))
const node = computed(() => c.value?.scene3D?.nodes.find((n) => n.id === selectedNode.value))

watch(
  () => props.id,
  () => {
    tab.value = c.value?.scene3D ? 'model' : 'overview'
    const focus = route.query.focus
    if (typeof focus === 'string' && c.value?.sentences.some((s) => s.id === focus)) tab.value = 'sentences'
    if (c.value) void progress.log({ type: 'study', courseId: c.value.id, refId: c.value.id, seconds: 0 })
  },
  { immediate: true },
)

watch(selectedNode, (id) => {
  const n = c.value?.scene3D?.nodes.find((x) => x.id === id)
  if (n && settings.s.scene.autoNarrate) void sayOnce(n.narration ?? n.description.en, settings.s)
})

async function runAnimation(a: { type: string; path: string[]; narration: string[] }) {
  scene.value?.clearFailures()
  if (a.type === 'failure') {
    for (const id of a.path) scene.value?.setFailure(id, true)
    flowStep.value = a.narration[0] ?? ''
    if (a.narration[0]) await sayOnce(a.narration.join(' '), settings.s)
    return
  }
  await scene.value?.playFlow(a.path, (id, i) => {
    selectedNode.value = id
    flowStep.value = a.narration[i] ?? ''
  })
}

function speakLine(text: string, speaker: string) {
  void sayOnce(text, settings.s, voiceOptions(content.character(speaker), 'en'))
}
</script>

<template>
  <section v-if="c">
    <div class="row spread">
      <div>
        <RouterLink :to="`/${c.category === 'meeting' ? 'meetings' : c.category === 'self-introduction' ? 'self-introduction' : c.category}`" class="small">← {{ c.category }}</RouterLink>
        <h1 data-testid="course-title">{{ t(c.title) }}</h1>
        <div class="row small">
          <span class="tag">Lv{{ c.difficulty }}</span>
          <span class="tag" :title="L('Computed from word count at ~150 wpm', '按约每分钟150词计算')">≈{{ computedDurationMinutes(c) }} min</span>
          <span v-for="tg in c.tags.slice(0, 6)" :key="tg" class="tag">{{ tg }}</span>
          <span class="tag">v{{ c.version }}</span>
        </div>
      </div>
      <div class="row">
        <select v-model="mode" aria-label="Playback mode"><option v-for="m in PLAYBACK_MODES" :key="m.id" :value="m.id">{{ L(m.en, m.zh) }}</option></select>
        <button class="primary" data-testid="play-course" @click="play([c.id], mode)">▶ {{ L('Play', '播放') }}</button>
      </div>
    </div>

    <div class="tabs" style="margin-top: 0.8rem">
      <button v-for="tb in tabs" :key="tb.id" :class="{ active: tab === tb.id }" :data-testid="`tab-${tb.id}`" @click="tab = tb.id">{{ L(tb.en, tb.zh) }}</button>
    </div>

    <div v-if="tab === 'overview'" class="col">
      <p v-if="c.summary">{{ t(c.summary) }}</p>
      <div v-if="c.learningObjectives.length" class="card">
        <strong>{{ L('Learning objectives', '学习目标') }}</strong>
        <ul><li v-for="(o, i) in c.learningObjectives" :key="i">{{ t(o) }}</li></ul>
      </div>
      <div class="grid wide">
        <div v-for="s in c.scenes" :key="s.id" class="card">
          <SmartImage :image-id="s.imageId" />
          <strong>{{ t(s.title) }}</strong>
          <p class="small">{{ t(s.description) }}</p>
          <p v-for="r in s.roles" :key="r.characterId" class="small muted">{{ content.character(r.characterId)?.name ?? r.characterId }} — {{ r.responsibility }}</p>
        </div>
      </div>
      <div v-if="c.characters.length" class="row">
        <div v-for="cid in c.characters" :key="cid" class="row card" style="padding: 0.5rem">
          <Avatar :character="content.character(cid)" :size="44" />
          <div class="small"><strong>{{ content.character(cid)?.name }}</strong><br /><span class="muted">{{ content.character(cid)?.role }}</span></div>
        </div>
      </div>
      <div v-if="c.commonMistakes.length" class="card">
        <strong>{{ L('Common mistakes', '常见错误') }}</strong>
        <table><tbody><tr v-for="(m, i) in c.commonMistakes" :key="i"><td class="diff-missing">{{ m.wrong }}</td><td>{{ m.right }}</td><td class="small muted">{{ m.note }}</td></tr></tbody></table>
      </div>
      <p v-if="c.relatedCourseIds.length" class="small">{{ L('Related', '相关课程') }}: <RouterLink v-for="r in c.relatedCourseIds" :key="r" :to="`/course/${r}`" style="margin-right: 0.6rem">{{ t(content.course(r)?.title, r) }}</RouterLink></p>
    </div>

    <div v-else-if="tab === 'model' && c.scene3D" class="col">
      <SceneView ref="scene" :nodes="graph.nodes" :edges="graph.edges" :selected="selectedNode" :tour-ids="c.scene3D.cameraPath.map((p) => p.nodeId).filter((x): x is string => !!x)" @select="selectedNode = $event" />
      <div class="row">
        <button v-for="a in c.scene3D.animations" :key="a.id" class="small" :data-testid="`anim-${a.id}`" @click="runAnimation(a)">{{ a.type === 'failure' ? '💥' : '➡️' }} {{ t(a.title) }}</button>
        <button class="small" @click="scene?.clearFailures(); flowStep = ''">{{ L('Clear', '清除') }}</button>
        <label class="small"><input v-model="settings.s.scene.autoNarrate" type="checkbox" /> {{ L('Narrate on click', '点击时朗读') }}</label>
      </div>
      <p v-if="flowStep" class="notice info">{{ flowStep }}</p>
      <div v-if="node" class="card" data-testid="node-detail">
        <div class="row spread"><strong>{{ t(node.label) }}</strong><span v-if="node.layer" class="tag">{{ node.layer }}</span></div>
        <p>{{ t(node.description) }}</p>
        <p v-if="node.narration" class="en">{{ node.narration }} <SpeakButton :text="node.narration" /></p>
        <RouterLink v-if="node.courseId" :to="`/course/${node.courseId}`" class="small">{{ L('Open related course', '打开相关课程') }} →</RouterLink>
      </div>
      <div class="grid">
        <button v-for="n in c.scene3D.nodes" :key="n.id" class="small" style="justify-content: flex-start" @click="selectedNode = n.id"><span :style="{ color: n.color }">■</span> {{ t(n.label) }}</button>
      </div>
      <div class="card">
        <strong>{{ L('Explain this architecture', '讲解这个架构') }}</strong>
        <RecorderPanel :ref-id="`${c.id}.explain`" :course-id="c.id" kind="explain-diagram" task="Explain this architecture diagram to a colleague in English" :keywords="c.scene3D.nodes.map((n) => n.label.en).slice(0, 10)" />
      </div>
    </div>

    <div v-else-if="tab === 'sentences'" class="col">
      <SentenceLayers v-for="s in c.sentences" :key="s.id" :sentence="s" :course-id="c.id" />
    </div>

    <div v-else-if="tab === 'dialogues'" class="col">
      <div class="row small">
        {{ L('Hide lines', '隐藏台词') }}:
        <label><input v-model="hideLines" type="radio" value="none" /> {{ L('none', '不隐藏') }}</label>
        <label><input v-model="hideLines" type="radio" value="you" /> {{ L('mine (role-play)', '我的台词（角色扮演）') }}</label>
        <label><input v-model="hideLines" type="radio" value="all" /> {{ L('all (listening)', '全部（听力）') }}</label>
      </div>
      <div v-for="d in c.dialogues" :key="d.id" class="card">
        <div class="row spread"><strong>{{ t(d.title) }}</strong><span class="tag">Lv{{ d.difficulty }}</span></div>
        <div v-for="l in d.lines" :key="l.id" class="row" style="align-items: flex-start; margin: 0.4rem 0">
          <Avatar :character="content.character(l.speaker)" :size="36" />
          <div style="flex: 1">
            <div class="small muted">{{ l.speaker === 'you' ? L('You', '你') : content.character(l.speaker)?.name ?? l.speaker }}</div>
            <div class="en" :class="{ 'hidden-text': hideLines === 'all' || (hideLines === 'you' && l.speaker === 'you') }">{{ l.en }}</div>
            <div class="zh small">{{ l.zh }}</div>
            <div v-if="l.note" class="small muted">💡 {{ l.note }}</div>
          </div>
          <button class="small ghost" @click="speakLine(l.en, l.speaker)">🔊</button>
        </div>
      </div>
    </div>

    <div v-else-if="tab === 'vocab'" class="col">
      <div v-for="v in c.vocabulary" :key="v.id" class="card">
        <div class="row spread"><div><strong class="en">{{ v.word }}</strong> <span class="muted small">{{ v.pos }} {{ v.ipaUs }}</span> <SpeakButton :text="v.word" /></div><MasteryBadge :item-id="v.id" /></div>
        <p>{{ v.zh }}</p>
      </div>
      <div v-if="c.collocations.length" class="card">
        <strong>{{ L('Collocations', '搭配') }}</strong>
        <div v-for="col in c.collocations" :key="col.id" class="row" style="margin: 0.3rem 0"><SpeakButton :text="col.phrase" /><strong>{{ col.phrase }}</strong><span class="muted">{{ col.zh }}</span><span v-if="col.example" class="small">— {{ col.example }}</span></div>
      </div>
      <div v-if="c.patterns.length" class="card">
        <strong>{{ L('Useful patterns', '常用句型') }}</strong>
        <div v-for="p in c.patterns" :key="p.pattern" style="margin: 0.4rem 0"><strong>{{ p.pattern }}</strong> <span class="muted small">{{ p.zh }}</span><br /><span class="small">{{ p.example }}</span></div>
      </div>
      <RouterLink to="/vocabulary" class="small">{{ L('Open vocabulary trainer', '打开词汇训练') }} →</RouterLink>
    </div>

    <div v-else-if="tab === 'listening'">
      <ListeningQuiz :tests="c.listeningTests" :course-id="c.id" :category="c.category" />
    </div>

    <div v-else-if="tab === 'speaking'" class="col">
      <div v-for="ex in c.shadowingExercises" :key="ex.id" class="card">
        <div class="row spread"><strong>{{ t(ex.title) }}</strong><span class="tag">{{ ex.mode }} ×{{ ex.repeat }}</span></div>
        <button class="small" @click="play([c.id], ex.mode === 'shadowing' ? 'shadow-pause' : 'repeat3', { onlyIds: ex.sentenceIds })">▶ {{ L('Start', '开始') }}</button>
      </div>
      <div v-for="ex in c.speakingExercises" :key="ex.id" class="card">
        <div class="row spread"><strong>{{ t(ex.prompt) }}</strong><span class="tag">{{ ex.type }}</span></div>
        <p v-if="ex.hints.length" class="small muted">{{ L('Hints', '提示') }}: {{ ex.hints.join(' · ') }}</p>
        <details v-if="ex.modelAnswer"><summary class="small">{{ L('Model answer', '参考答案') }}</summary><p>{{ ex.modelAnswer }}</p></details>
        <RecorderPanel :ref-id="ex.id" :course-id="c.id" :kind="ex.type" :task="ex.prompt.en" :keywords="ex.hints.filter((h) => h.split(' ').length <= 3)" />
      </div>
    </div>
  </section>
  <section v-else>
    <h1>{{ L('Course not found', '找不到课程') }}</h1>
    <RouterLink to="/">{{ L('Back to dashboard', '返回首页') }}</RouterLink>
  </section>
</template>

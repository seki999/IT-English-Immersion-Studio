<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Recorder, recorderCapability, type RecordingOutput } from '@/engines/RecognitionEngine/recorder'
import { buildFeedbackPrompt, compareTranscript, fluencyStats, keywordCoverage, parseFeedbackJSON, type FeedbackJSON } from '@/engines/SpeakingAnalysis'
import { recognizers, pronunciation } from '@/services'
import { useSettingsStore } from '@/stores/settings'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { db } from '@/db'

/**
 * Record → transcript → transcript-based analysis → optional ChatGPT feedback.
 * Pronunciation scores are never invented: only what the transcript can show.
 */
const props = withDefaults(
  defineProps<{ refId: string; courseId?: string; task: string; question?: string; reference?: string; keywords?: string[]; kind?: string; role?: string }>(),
  { keywords: () => [], kind: 'free' },
)
const emit = defineEmits<{ analysed: [score: number | null] }>()

const settings = useSettingsStore()
const progress = useProgressStore()
const { L } = useI18n()

const recorder = new Recorder()
const cap = recorderCapability()
const recognizer = computed(() => recognizers[settings.s.recognition])
const recCap = computed(() => recognizer.value.capability())
const recording = ref(false)
const level = ref(0)
const output = ref<RecordingOutput | null>(null)
const audioUrl = ref('')
const transcript = ref('')
const interim = ref('')
const error = ref('')
const status = ref('')
const feedbackText = ref('')
const feedback = ref<FeedbackJSON | null>(null)
const feedbackError = ref('')
const saved = ref(false)
recorder.onLevel = (l) => (level.value = l)

const needsConsent = computed(() => settings.s.recognition === 'web-speech-recognition' && !settings.s.recognitionConsent)

async function start() {
  error.value = ''
  transcript.value = ''
  interim.value = ''
  feedback.value = null
  saved.value = false
  try {
    await recorder.start()
    recording.value = true
    if (settings.s.recognition === 'web-speech-recognition' && settings.s.recognitionConsent && recCap.value.available && recognizer.value.start) {
      let finalText = ''
      await recognizer.value.start('en-US', (r) => {
        if (r.isFinal) {
          finalText = `${finalText} ${r.transcript}`.trim()
          transcript.value = finalText
          interim.value = ''
        } else interim.value = r.transcript
      })
    }
  } catch (e) {
    recording.value = false
    error.value = e instanceof Error ? e.message : String(e)
  }
}

async function stop() {
  recognizer.value.stop?.()
  const out = await recorder.stop()
  recording.value = false
  level.value = 0
  output.value = out
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
  audioUrl.value = URL.createObjectURL(out.blob)
  if (settings.s.recognition === 'whisper-local' && recognizer.value.transcribe) {
    status.value = L('Transcribing on this device…', '正在本机转写…')
    try {
      transcript.value = (await recognizer.value.transcribe(out.blob, 'en')).transcript
      status.value = ''
    } catch (e) {
      status.value = ''
      error.value = `Whisper: ${e instanceof Error ? e.message : String(e)}`
    }
  }
}

const comparison = computed(() => (props.reference && transcript.value.trim() ? compareTranscript(props.reference, transcript.value) : null))
const fluency = computed(() => (transcript.value.trim() ? fluencyStats(transcript.value, output.value?.durationMs ?? 0, output.value?.silenceGapsMs ?? []) : null))
const coverage = computed(() => (props.keywords.length && transcript.value.trim() ? keywordCoverage(transcript.value, props.keywords) : null))
const prompt = computed(() =>
  buildFeedbackPrompt({ task: props.task, question: props.question, reference: props.reference, transcript: transcript.value || '(no transcript)', level: settings.s.level, role: props.role }),
)

async function analyse() {
  const score = comparison.value ? comparison.value.similarity : coverage.value ? Math.round(coverage.value.ratio * 100) : null
  await progress.log({
    type: 'speaking',
    refId: props.refId,
    courseId: props.courseId,
    seconds: Math.round((output.value?.durationMs ?? 0) / 1000),
    score: score ?? undefined,
    meta: { kind: props.kind, wpm: fluency.value?.wordsPerMinute ?? 0, basis: comparison.value ? 'transcript-similarity' : 'keyword-coverage' },
  })
  if (score !== null && score >= 80) await progress.evidence(props.refId, 'sentence', props.reference ? 'used' : 'free', props.courseId)
  emit('analysed', score)
}

async function copyPrompt() {
  await navigator.clipboard?.writeText(prompt.value).catch(() => undefined)
  status.value = L('Prompt copied. Paste it into ChatGPT, then paste the JSON reply below.', '提示词已复制。粘贴到 ChatGPT，再把返回的 JSON 粘贴到下方。')
}

async function importFeedback() {
  feedbackError.value = ''
  try {
    feedback.value = parseFeedbackJSON(feedbackText.value)
    await db.analyses.add({ refId: props.refId, createdAt: Date.now(), source: 'chatgpt-import', data: JSON.parse(JSON.stringify(feedback.value)) })
  } catch (e) {
    feedbackError.value = e instanceof Error ? e.message : String(e)
  }
}

async function saveLocal() {
  if (!output.value) return
  await db.recordings.add({
    refId: props.refId,
    courseId: props.courseId,
    createdAt: Date.now(),
    durationMs: output.value.durationMs,
    mimeType: output.value.mimeType,
    blob: output.value.blob,
    transcript: transcript.value,
    referenceText: props.reference,
  })
  saved.value = true
}

onBeforeUnmount(() => {
  recorder.cancel()
  recognizer.value.stop?.()
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
})
</script>

<template>
  <div class="recorder col" data-testid="recorder-panel">
    <div class="row">
      <button v-if="!recording" class="primary" :disabled="!cap.available" data-testid="record-start" @click="start">⏺ {{ L('Record', '录音') }}</button>
      <button v-else class="danger" data-testid="record-stop" @click="stop">⏹ {{ L('Stop', '停止') }}</button>
      <span v-if="recording" class="meter" :style="{ width: `${Math.round(level * 160)}px` }" aria-hidden="true" />
      <audio v-if="audioUrl" :src="audioUrl" controls style="height: 36px" />
      <button v-if="output && !saved" class="small" @click="saveLocal">💾 {{ L('Keep on this device', '保存到本机') }}</button>
      <span v-if="saved" class="tag ok">{{ L('Saved locally', '已保存到本机') }}</span>
    </div>
    <p v-if="!cap.available" class="notice small">{{ cap.reason }} {{ L('You can still type what you said below.', '你仍可在下方输入你说的内容。') }}</p>
    <p v-if="needsConsent" class="notice small">
      {{ L('Live recognition uses the browser speech service, which may send audio to its vendor. Enable it in Settings, or type your answer.', '实时识别使用浏览器语音服务，可能会把音频发送给浏览器厂商。可在设置中开启，或手动输入。') }}
    </p>
    <p v-else-if="!recCap.available" class="notice small">{{ recCap.reason }}</p>
    <p v-if="error" class="notice bad small">{{ error }}</p>
    <p v-if="status" class="notice info small">{{ status }}</p>
    <label class="col" style="align-items: stretch">
      <span class="small muted">{{ L('Transcript (edit or type what you said)', '转写文本（可修改或手动输入）') }}</span>
      <textarea v-model="transcript" data-testid="transcript" :placeholder="interim || L('Your spoken answer…', '你说的内容…')" />
    </label>
    <div class="row">
      <button :disabled="!transcript.trim()" data-testid="analyse" @click="analyse">📊 {{ L('Analyse transcript', '分析文本') }}</button>
      <button :disabled="!transcript.trim()" @click="copyPrompt">📋 {{ L('Copy ChatGPT feedback prompt', '复制 ChatGPT 反馈提示词') }}</button>
    </div>

    <div v-if="comparison || fluency || coverage" class="card" data-testid="analysis">
      <p class="small muted">
        {{ L('Transcript-based analysis only. Pronunciation, stress and intonation are not scored:', '仅基于转写文本分析。不对发音、重音、语调打分：') }} {{ pronunciation.capability().reason }}
      </p>
      <div v-if="comparison">
        <strong>{{ L('Similarity to reference', '与参考文本相似度') }}: {{ comparison.similarity }}%</strong>
        <p>
          <template v-for="(op, i) in comparison.ops" :key="i">
            <span v-if="op.type === 'match'">{{ op.ref }} </span>
            <span v-else-if="op.type === 'missing'" class="diff-missing" title="missing">{{ op.ref }}</span>
            <span v-else-if="op.type === 'extra'" class="diff-extra" title="extra">+{{ op.hyp }}</span>
            <span v-else class="diff-sub" :title="`said “${op.hyp}”`">{{ op.ref }}→{{ op.hyp }}</span>
            {{ ' ' }}
          </template>
        </p>
        <p v-if="comparison.outOfOrder.length" class="small">{{ L('Order issues', '语序问题') }}: {{ comparison.outOfOrder.join(', ') }}</p>
      </div>
      <div v-if="coverage" class="small">
        {{ L('Keywords used', '使用的关键词') }}: <span v-for="k in coverage.hit" :key="k" class="tag ok">{{ k }}</span>
        · {{ L('missed', '未用') }}: <span v-for="k in coverage.missed" :key="k" class="tag warn">{{ k }}</span>
      </div>
      <div v-if="fluency" class="small row">
        <span>{{ fluency.words }} words</span>
        <span v-if="fluency.wordsPerMinute">{{ fluency.wordsPerMinute }} wpm</span>
        <span v-if="output">{{ L('pauses', '停顿') }} {{ fluency.pauses }} ({{ L('long', '长') }} {{ fluency.longPauses }})</span>
        <span>{{ L('fillers', '填充词') }} {{ fluency.fillerCount }}</span>
        <span v-if="fluency.repeatedWords.length">{{ L('repeated', '重复') }}: {{ fluency.repeatedWords.join(', ') }}</span>
      </div>
    </div>

    <details>
      <summary class="small">{{ L('ChatGPT feedback (prompt & JSON import)', 'ChatGPT 反馈（提示词与 JSON 导入）') }}</summary>
      <pre class="small">{{ prompt }}</pre>
      <textarea v-model="feedbackText" class="mono" :placeholder="L('Paste the JSON reply here', '在此粘贴 JSON 回复')" />
      <button class="small" :disabled="!feedbackText.trim()" @click="importFeedback">{{ L('Import feedback', '导入反馈') }}</button>
      <p v-if="feedbackError" class="notice bad small">{{ feedbackError }}</p>
      <div v-if="feedback" class="card small" data-testid="feedback">
        <div class="row"><span v-for="(v, k) in feedback.scores" :key="k" class="tag">{{ k }} {{ v }}/5</span></div>
        <p><strong>{{ L('Corrected', '修正') }}:</strong> {{ feedback.corrected }}</p>
        <p><strong>{{ L('Natural', '自然') }}:</strong> {{ feedback.natural }}</p>
        <p><strong>{{ L('Professional', '专业') }}:</strong> {{ feedback.professional }}</p>
        <ul><li v-for="(e, i) in feedback.keyErrors" :key="i">{{ e.wrong }} → {{ e.right }} — {{ e.why }}</li></ul>
        <p v-if="feedback.nextPractice.length">{{ L('Next', '下一步') }}: {{ feedback.nextPractice.join(' · ') }}</p>
      </div>
    </details>
  </div>
</template>

<style scoped>
.meter { display: inline-block; height: 10px; border-radius: 5px; background: var(--ok); min-width: 4px; transition: width 0.08s; }
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useI18n } from '@/composables/useI18n'
import { parseCourseText, type ValidationReport } from '@/engines/ContentEngine/validate'
import { computedDurationMinutes } from '@/engines/ContentEngine/registry'
import { CourseType, JobRole, SCHEMA_VERSION, type Course } from '@/types/schema'
import { download } from '@/utils/scene'
import { db } from '@/db'

const content = useContentStore()
const { t, L } = useI18n()
const tab = ref<'library' | 'import' | 'prompt' | 'images'>('library')

/* ---------- import ---------- */
const raw = ref('')
const reports = ref<ValidationReport[]>([])
const parseError = ref('')
const importMsg = ref('')
function check() {
  parseError.value = ''
  importMsg.value = ''
  reports.value = []
  try {
    reports.value = parseCourseText(raw.value).map((x) => content.validate(x))
  } catch (e) {
    parseError.value = e instanceof Error ? e.message : String(e)
  }
}
async function onFile(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0]
  if (!f) return
  if (f.size > 5_000_000) {
    parseError.value = 'File is larger than 5 MB.'
    return
  }
  raw.value = await f.text()
  check()
}
const valid = computed(() => reports.value.filter((r) => r.ok && r.course).map((r) => r.course!))
async function doImport() {
  if (!valid.value.length) return
  await content.importCourses(valid.value, 'manual-import')
  importMsg.value = `${valid.value.length} course(s) imported.`
  raw.value = ''
  reports.value = []
}

/* ---------- library ---------- */
const filter = ref('')
const list = computed(() => content.courses.filter((c) => !filter.value || `${c.id} ${c.title.en} ${c.title.zh}`.toLowerCase().includes(filter.value.toLowerCase())))
const exportOne = (c: Course) => download(`${c.id}.v${c.version}.json`, JSON.stringify(c, null, 2))
const exportImported = () => download(`imported-courses-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ courses: content.imported }, null, 2))
const history = ref<Record<string, number>>({})
async function loadHistory(id: string) {
  const row = await db.courses.get(id)
  history.value = { ...history.value, [id]: row?.history.length ?? 0 }
}
async function remove(id: string) {
  if (!confirm(L(`Delete imported course ${id}? Learning records are kept.`, `删除导入课程 ${id}？学习记录会保留。`))) return
  await content.deleteImported(id)
}

/* ---------- prompt builder ---------- */
const pType = ref<string>('dialogue')
const pTopic = ref('Explaining a Kubernetes rollout failure to the team lead')
const pLevel = ref(3)
const pRole = ref<string>('cloud-engineer')
const pCount = ref(10)
const pId = computed(() => `custom-${pTopic.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/-+$/, '')}`)
const prompt = computed(
  () => `Create ONE English-learning course as JSON for "IT English Immersion Studio".
Follow the JSON Schema in schemas/course.schema.json exactly (schemaVersion "${SCHEMA_VERSION}").

Course requirements:
- id: "${pId.value}" (lowercase, digits, "-" only), version: 1
- courseType: "${pType.value}", category: "${pType.value === 'interview-set' ? 'interview' : pType.value === 'technical-model' ? 'technical' : pType.value === 'vocabulary-set' ? 'vocabulary' : pType.value === 'shadowing' ? 'shadowing' : pType.value === 'meeting' ? 'meeting' : 'workplace'}"
- topic: ${pTopic.value}
- learner: senior IT engineer in Japan (20+ years), level ${pLevel.value}/5, target role "${pRole.value}"
- title/summary/explanations bilingual: {"en": "...", "zh": "..."} (Chinese explanations)
- at least ${pCount.value} sentences, each with chunks, words (text, zh), grammar.zh, pattern, alternatives, scenario, outputPrompt
${pType.value === 'dialogue' ? '- 1 main dialogue (8-14 lines) + an easier and a harder variant; speakers are fictional characters: emma, sarah, david, alex, priya, michael, james, olivia, or "you"\n' : ''}${pType.value === 'meeting' ? '- meeting meta (agenda, decisions, actionItems, summary) and a meetingScript of 15-30 lines; mark key lines with "key": true\n' : ''}${pType.value === 'technical-model' ? '- scene3D with 6-12 nodes (id, label, shape, color "#rrggbb", position [x,y,z], description, narration), edges, and at least one "flow" animation\n' : ''}${pType.value === 'interview-set' ? '- interviewQuestions with answers.basic/standard/advanced, experienceTemplate using [bracketed] slots, explanation.zh, vocabulary, mistakes, followUps\n' : ''}${pType.value === 'vocabulary-set' ? '- vocabulary entries with IPA (ipaUk, ipaUs), itMeaning, 3 collocations each (with example), examples, commonErrors\n' : ''}- 3 listeningTests (options + correct answer index) and 1 speakingExercise
- imageRequests: 1-3 items with path "assets/images/<category>/<id>.webp" and altEn/altZh

Rules:
- Natural, current workplace English used in international IT teams. No placeholder text (no "Lorem ipsum", no "TODO").
- Use fictional companies only. No real customer names, internal system names, IP addresses, account IDs or keys.
- Never invent the learner's personal achievements; use [bracketed] slots for personal details.
- Output ONLY the JSON object, no commentary.`,
)
async function copyPrompt() {
  await navigator.clipboard?.writeText(prompt.value).catch(() => undefined)
}

/* ---------- images ---------- */
const cov = computed(() => {
  void content.imageVersion
  return content.images.coverage()
})
const requests = computed(() => {
  void content.imageVersion
  const all = [...content.bundledImageRequests, ...content.courses.flatMap((c) => c.imageRequests)]
  const seen = new Set<string>()
  return all.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
})
const missing = computed(() => requests.value.filter((r) => !content.imageUrl(r.id)))
const exportRequests = () => download('image-requests.json', JSON.stringify({ schemaVersion: SCHEMA_VERSION, generatedAt: new Date().toISOString(), requests: missing.value }, null, 2))
</script>

<template>
  <section>
    <h1>{{ L('Content Manager', '内容管理') }}</h1>
    <div class="tabs">
      <button :class="{ active: tab === 'library' }" @click="tab = 'library'">{{ L('Library', '课程库') }} ({{ content.courses.length }})</button>
      <button :class="{ active: tab === 'import' }" data-testid="tab-import" @click="tab = 'import'">{{ L('Import JSON', '导入 JSON') }}</button>
      <button :class="{ active: tab === 'prompt' }" @click="tab = 'prompt'">{{ L('ChatGPT prompt', 'ChatGPT 提示词') }}</button>
      <button :class="{ active: tab === 'images' }" data-testid="tab-images" @click="tab = 'images'">{{ L('Images', '图片') }} ({{ cov.ready }}/{{ cov.total }})</button>
    </div>

    <div v-if="tab === 'library'" class="col">
      <p v-if="content.problems.length" class="notice bad small">{{ content.problems.length }} {{ L('bundled file(s) failed validation', '个内置文件校验失败') }}: {{ content.problems.map((p) => p.file).join(', ') }}</p>
      <div class="row"><input v-model="filter" type="search" :placeholder="L('Filter', '筛选')" /><button class="small" :disabled="!content.imported.length" @click="exportImported">⬇ {{ L('Export imported courses', '导出导入的课程') }}</button></div>
      <table class="small">
        <thead><tr><th>id</th><th>{{ L('Title', '标题') }}</th><th>{{ L('Type', '类型') }}</th><th>v</th><th>≈min</th><th>{{ L('Source', '来源') }}</th><th /></tr></thead>
        <tbody>
          <tr v-for="c in list" :key="c.id">
            <td><RouterLink :to="`/course/${c.id}`">{{ c.id }}</RouterLink></td>
            <td>{{ t(c.title) }}</td><td>{{ c.courseType }}</td><td>{{ c.version }}</td><td>{{ computedDurationMinutes(c) }}</td>
            <td><span class="tag" :class="{ warn: content.isImported(c.id) }">{{ content.isImported(c.id) ? 'imported' : 'bundled' }}</span></td>
            <td class="row">
              <button class="small" @click="exportOne(c)">⬇</button>
              <template v-if="content.isImported(c.id)">
                <button class="small" @click="loadHistory(c.id)">{{ L('Versions', '版本') }}<span v-if="history[c.id] !== undefined"> ({{ history[c.id] }})</span></button>
                <button v-if="history[c.id]" class="small" @click="content.rollback(c.id).then(() => loadHistory(c.id))">↶ {{ L('Rollback', '回滚') }}</button>
                <button class="small danger" @click="remove(c.id)">✕</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="tab === 'import'" class="col">
      <p class="notice small">{{ L('Imported JSON is treated as untrusted: it is validated against the schema, scanned for scripts and placeholders, and rendered only as text.', '导入的 JSON 视为不可信：会按 Schema 校验、检查脚本和占位文本，并且只作为纯文本显示。') }}</p>
      <input type="file" accept=".json,application/json,text/plain" data-testid="import-file" @change="onFile" />
      <textarea v-model="raw" class="mono" data-testid="import-text" style="min-height: 220px" :placeholder="L('Paste ChatGPT output (JSON, ```json fences are fine)', '粘贴 ChatGPT 输出（JSON，可带 ```json 代码块）')" />
      <div class="row"><button data-testid="import-validate" @click="check">✓ {{ L('Validate', '校验') }}</button><button class="primary" :disabled="!valid.length" data-testid="import-confirm" @click="doImport">⬆ {{ L('Import valid courses', '导入有效课程') }} ({{ valid.length }})</button></div>
      <p v-if="parseError" class="notice bad" data-testid="import-error">{{ parseError }}</p>
      <p v-if="importMsg" class="notice info" data-testid="import-ok">{{ importMsg }}</p>
      <div v-for="(r, i) in reports" :key="i" class="card" data-testid="import-report">
        <div class="row spread"><strong>{{ r.course ? `${r.course.id} v${r.course.version}` : `#${i + 1}` }}</strong><span class="tag" :class="r.ok ? 'ok' : 'bad'">{{ r.ok ? 'valid' : 'invalid' }}</span></div>
        <p v-if="r.course" class="small">{{ t(r.course.title) }} · {{ r.course.courseType }} · ≈{{ computedDurationMinutes(r.course) }} min</p>
        <p class="small muted">{{ Object.entries(r.stats).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ') }}</p>
        <ul class="small"><li v-for="e in r.errors" :key="e" style="color: var(--bad)">{{ e }}</li><li v-for="w in r.warnings" :key="w" style="color: var(--warn)">{{ w }}</li></ul>
        <details v-if="r.course && r.course.sentences.length"><summary class="small">{{ L('Preview', '预览') }}</summary><p v-for="s in r.course.sentences.slice(0, 5)" :key="s.id" class="small">{{ s.en }} — <span class="muted">{{ s.zh }}</span></p></details>
      </div>
    </div>

    <div v-else-if="tab === 'prompt'" class="col">
      <div class="row">
        <label>{{ L('Type', '类型') }} <select v-model="pType"><option v-for="ct in CourseType.options" :key="ct" :value="ct">{{ ct }}</option></select></label>
        <label>Lv <select v-model.number="pLevel"><option v-for="n in 5" :key="n" :value="n">{{ n }}</option></select></label>
        <label>{{ L('Role', '岗位') }} <select v-model="pRole"><option v-for="r in JobRole.options" :key="r" :value="r">{{ r }}</option></select></label>
        <label>{{ L('Sentences', '句子数') }} <input v-model.number="pCount" type="number" min="5" max="40" style="width: 70px" /></label>
      </div>
      <input v-model="pTopic" :placeholder="L('Topic', '主题')" />
      <pre class="small" data-testid="prompt-preview">{{ prompt }}</pre>
      <button class="primary" @click="copyPrompt">📋 {{ L('Copy prompt', '复制提示词') }}</button>
      <p class="small muted">{{ L('Then paste ChatGPT’s JSON into “Import JSON”. See docs/CONTENT_GUIDE.md and prompts/ for more templates.', '然后把 ChatGPT 返回的 JSON 粘贴到“导入 JSON”。更多模板见 docs/CONTENT_GUIDE.md 和 prompts/。') }}</p>
    </div>

    <div v-else class="col">
      <div class="row"><span class="tag">{{ L('Requested', '需求') }} {{ cov.total }}</span><span class="tag ok">{{ L('Ready', '已生成') }} {{ cov.ready }}</span><span class="tag warn">{{ L('Missing', '缺失') }} {{ cov.missing }}</span>
        <button class="small" @click="content.refreshImageManifest()">↻ {{ L('Reload manifest', '重新加载清单') }}</button>
        <button class="small" @click="exportRequests">⬇ {{ L('Export missing requests', '导出缺失图片需求') }}</button>
      </div>
      <p class="small muted">{{ L('Images are generated by Codex using prompts/codex-image-generation.md, then registered in content/manifests/image-manifest.json. Missing images show a labelled placeholder.', '图片由 Codex 按 prompts/codex-image-generation.md 生成，并登记到 content/manifests/image-manifest.json。缺失图片显示带说明的占位图。') }}</p>
      <table class="small" data-testid="image-requests">
        <thead><tr><th>id</th><th>{{ L('Category', '类别') }}</th><th>path</th><th>{{ L('Status', '状态') }}</th></tr></thead>
        <tbody><tr v-for="r in requests" :key="r.id"><td>{{ r.id }}</td><td>{{ r.category }}</td><td><code>{{ r.path }}</code></td><td><span class="tag" :class="content.imageUrl(r.id) ? 'ok' : 'warn'">{{ content.imageUrl(r.id) ? 'ready' : 'missing' }}</span></td></tr></tbody>
      </table>
    </div>
  </section>
</template>

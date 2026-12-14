<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { useProgressStore } from '@/stores/progress'
import { useContentStore } from '@/stores/content'
import { useI18n } from '@/composables/useI18n'
import { recognizers, sayOnce, syncFor, webSpeech, aiFor } from '@/services'
import { JobRole } from '@/types/schema'
import { download } from '@/utils/scene'

const settings = useSettingsStore()
const progress = useProgressStore()
const content = useContentStore()
const { L } = useI18n()
const s = settings.s
const p = computed(() => settings.profile)
const msg = ref('')
const err = ref('')

const voices = computed(() => webSpeech.listVoices().filter((v) => /^(en|zh)/i.test(v.lang)))
const speechCap = webSpeech.capability()
const recCaps = computed(() => Object.entries(recognizers).map(([id, r]) => ({ id, label: r.label, cap: r.capability() })))

function testVoice() {
  void sayOnce('Hello! This is how I will sound in your lessons.', s, { lang: 'en' })
}

async function exportBackup() {
  const data = await progress.exportBackup({ profile: { ...settings.profile }, settings: settings.exportable() as unknown as Record<string, unknown>, importedCourses: content.imported })
  download(`iteis-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2))
}
async function importBackup(ev: Event) {
  err.value = ''
  msg.value = ''
  const f = (ev.target as HTMLInputElement).files?.[0]
  if (!f) return
  try {
    const r = await progress.importBackup(JSON.parse(await f.text()), 'merge')
    if (r.profile) settings.profile = { ...settings.profile, ...r.profile }
    msg.value = L(`Merged ${r.progress} progress records and ${r.events} new events. Newer local records were kept.`, `已合并 ${r.progress} 条进度和 ${r.events} 条新事件，较新的本地记录已保留。`)
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  }
}

async function syncNow(dir: 'push' | 'pull') {
  err.value = ''
  msg.value = ''
  try {
    const sp = syncFor(s)
    const cap = sp.capability()
    if (!cap.available) throw new Error(cap.reason)
    if (dir === 'push') msg.value = `pushed ${(await sp.push(progress.list)).pushed}`
    else {
      const items = await sp.pull()
      for (const it of items) {
        const cur = progress.get(it.itemId)
        if (!cur || (it.lastReviewedAt ?? 0) > (cur.lastReviewedAt ?? 0)) await progress.save(it)
      }
      msg.value = `pulled ${items.length}`
    }
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  }
}

async function testAI() {
  err.value = ''
  msg.value = ''
  try {
    const ai = aiFor(s)
    const cap = ai.capability()
    if (!cap.available) throw new Error(cap.reason)
    msg.value = (await ai.chat([{ role: 'user', content: 'Reply with the single word: ready' }])).slice(0, 80)
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  }
}
const skillsText = computed({
  get: () => p.value.skills.join(', '),
  set: (v: string) => (settings.profile.skills = v.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 40)),
})
</script>

<template>
  <section class="col">
    <h1>{{ L('Settings', '设置') }}</h1>
    <p v-if="msg" class="notice info">{{ msg }}</p>
    <p v-if="err" class="notice bad">{{ err }}</p>

    <div class="card col">
      <h3>{{ L('Learning', '学习') }}</h3>
      <div class="row">
        <label>{{ L('Explanation language', '讲解语言') }} <select v-model="s.explainLang"><option value="zh">中文</option><option value="en">English</option><option value="mixed">中英混合</option></select></label>
        <label>{{ L('Level', '难度') }} <select v-model.number="s.level"><option v-for="n in 5" :key="n" :value="n">Lv{{ n }}</option></select></label>
        <label>{{ L('Daily minutes', '每日分钟') }} <input v-model.number="s.dailyMinutes" type="number" min="10" max="300" style="width: 80px" /></label>
        <label>{{ L('Theme', '主题') }} <select v-model="s.theme" @change="settings.applyTheme()"><option value="dark">Dark</option><option value="light">Light</option></select></label>
      </div>
      <div class="row small">
        {{ L('Daily plan split (relative weights)', '每日计划比例（相对权重）') }}:
        <label v-for="(_, k) in s.planSplit" :key="k">{{ k }} <input v-model.number="s.planSplit[k]" type="number" min="0" max="120" style="width: 64px" /></label>
      </div>
    </div>

    <div class="card col">
      <h3>{{ L('Voice', '语音') }}</h3>
      <p class="small muted">{{ speechCap.available ? L(`${voices.length} English/Chinese voices available on this device.`, `本设备有 ${voices.length} 个英语/中文语音。`) : speechCap.reason }}</p>
      <div class="row">
        <label>{{ L('Speech', '朗读') }} <select v-model="s.speech"><option value="web-speech">Web Speech (browser TTS)</option><option value="silent">{{ L('Silent (subtitles only)', '静音（仅字幕）') }}</option></select></label>
        <button class="small" @click="testVoice">🔊 {{ L('Test', '试听') }}</button>
      </div>
      <details><summary class="small">{{ L('Installed voices', '已安装语音') }}</summary><p class="small">{{ voices.map((v) => `${v.name} (${v.lang})`).join(' · ') || '—' }}</p></details>
    </div>

    <div class="card col">
      <h3>{{ L('Speech recognition', '语音识别') }}</h3>
      <div v-for="r in recCaps" :key="r.id" class="row small">
        <label><input v-model="s.recognition" type="radio" :value="r.id" /> {{ r.label }}</label>
        <span class="tag" :class="r.cap.available ? 'ok' : 'warn'">{{ r.cap.available ? 'available' : 'unavailable' }}</span>
        <span class="muted">{{ r.cap.reason }}</span>
      </div>
      <label class="small"><input v-model="s.recognitionConsent" type="checkbox" data-testid="recognition-consent" /> {{ L('I understand that browser speech recognition may send my audio to the browser vendor’s service.', '我了解浏览器语音识别可能会把音频发送到浏览器厂商的服务。') }}</label>
    </div>

    <div class="card col">
      <h3>{{ L('AI (optional)', 'AI（可选）') }}</h3>
      <p class="small muted">{{ L('Default is prompt-only: copy prompts to ChatGPT yourself, no API key, ¥0. An API key is stored only in this browser and is never exported or committed.', '默认仅提示词模式：自己把提示词复制到 ChatGPT，无需 API Key，零成本。API Key 只保存在本浏览器，不会导出或提交。') }}</p>
      <div class="row">
        <label><input v-model="s.ai.provider" type="radio" value="prompt-only" /> Prompt only</label>
        <label><input v-model="s.ai.provider" type="radio" value="openai-compatible" /> OpenAI-compatible API</label>
      </div>
      <div v-if="s.ai.provider === 'openai-compatible'" class="row">
        <input v-model="s.ai.baseUrl" placeholder="https://api.openai.com/v1" style="min-width: 280px" />
        <input v-model="s.ai.model" placeholder="model" />
        <input v-model="s.ai.apiKey" type="password" autocomplete="off" placeholder="API key (local only)" />
        <label class="small"><input v-model="s.ai.consentToSend" type="checkbox" /> {{ L('Allow sending my transcripts to this API', '允许把我的转写文本发送到该 API') }}</label>
        <button class="small" :disabled="!s.ai.apiKey || !s.ai.consentToSend" @click="testAI">{{ L('Test', '测试') }}</button>
      </div>
    </div>

    <div class="card col">
      <h3>{{ L('Sync (optional)', '同步（可选）') }}</h3>
      <div class="row">
        <label><input v-model="s.sync.provider" type="radio" value="local-only" /> {{ L('Local only (default)', '仅本地（默认）') }}</label>
        <label><input v-model="s.sync.provider" type="radio" value="ucb" /> UniversalCloudBackend</label>
      </div>
      <div v-if="s.sync.provider === 'ucb'" class="row">
        <input v-model="s.sync.apiBaseUrl" placeholder="https://your-backend.example/api/v1" style="min-width: 300px" />
        <input v-model="s.sync.appId" placeholder="appId" />
        <button class="small" @click="syncNow('push')">⬆ Push</button>
        <button class="small" @click="syncNow('pull')">⬇ Pull</button>
      </div>
      <p class="small muted">{{ L('Only progress records (item ids, mastery, schedule) are synced. Recordings, resume and job descriptions never leave the device.', '只同步学习进度（条目 id、掌握度、复习计划）。录音、简历、职位描述不会离开本设备。') }}</p>
    </div>

    <div class="card col">
      <h3>{{ L('My profile (local only)', '我的资料（仅本地）') }}</h3>
      <div class="row">
        <input v-model="settings.profile.displayName" :placeholder="L('Display name', '显示名')" />
        <input v-model.number="settings.profile.yearsExperience" type="number" min="0" max="60" :placeholder="L('Years', '年数')" style="width: 90px" />
        <input v-model="settings.profile.currentRole" :placeholder="L('Current role', '当前职位')" />
      </div>
      <input v-model="skillsText" :placeholder="L('Skills, comma separated', '技能，用逗号分隔')" />
      <div class="row small"><label v-for="r in JobRole.options" :key="r"><input v-model="settings.profile.targetRoles" type="checkbox" :value="r" /> {{ r }}</label></div>
    </div>

    <div class="card col">
      <h3>{{ L('Backup', '备份') }}</h3>
      <div class="row">
        <button data-testid="export-backup" @click="exportBackup">⬇ {{ L('Export learning backup', '导出学习备份') }}</button>
        <label class="btn">⬆ {{ L('Import backup (merge)', '导入备份（合并）') }} <input type="file" accept=".json" hidden @change="importBackup" /></label>
      </div>
      <p class="small muted">{{ L('Import merges: newer local records are never overwritten. The API key is never included in backups.', '导入为合并模式：不会覆盖较新的本地记录。备份中永远不包含 API Key。') }}</p>
      <button class="small danger" style="align-self: flex-start" @click="settings.reset()">{{ L('Reset settings to defaults', '恢复默认设置') }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { player } from '@/services'
import { useI18n } from '@/composables/useI18n'

const { L } = useI18n()
const st = player.state
const item = computed(() => st.segments[st.seg]?.items[st.idx])
const seg = computed(() => st.segments[st.seg])
const visible = computed(() => st.segments.length > 0)
const playing = computed(() => st.status === 'playing' || st.status === 'waiting')
</script>

<template>
  <div v-if="visible" class="player-bar" data-testid="player-bar">
    <button class="small" :aria-label="L('Previous sentence', '上一句')" @click="player.prevSentence()">⏮</button>
    <button class="small primary" data-testid="player-toggle" @click="player.toggle()">{{ playing ? '⏸' : '▶' }}</button>
    <button class="small" :aria-label="L('Next sentence', '下一句')" @click="player.nextSentence()">⏭</button>
    <button class="small" :aria-label="L('Stop', '停止')" @click="player.stop()">⏹</button>
    <div class="now small">
      <strong>{{ seg?.title }}</strong> · <span data-testid="player-now">{{ item?.display.en ?? item?.display.label ?? '' }}</span>
    </div>
    <span class="tag" data-testid="player-status">{{ st.status }}</span>
    <RouterLink to="/tv" class="small">📺 {{ L('Open TV', '打开电视台') }}</RouterLink>
  </div>
</template>

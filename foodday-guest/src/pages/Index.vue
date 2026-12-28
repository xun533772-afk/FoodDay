<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import Product from './Product.vue'
import { writer, type GatePhase } from '../services/writer'
const phase = ref<GatePhase | 'waiting'>('waiting')
function enter() {
  phase.value = 'waiting'
  try {
    writer.start(navigator.locks, (value) => {
      phase.value = value
    })
  } catch {
    phase.value = 'unsupported'
  }
}
function leave() {
  writer.stop()
  phase.value = 'waiting'
}
function resume(event: PageTransitionEvent) {
  if (event.persisted) window.location.reload()
}
onMounted(() => {
  window.addEventListener('pagehide', leave)
  window.addEventListener('pageshow', resume)
  enter()
})
onUnmounted(() => {
  leave()
  window.removeEventListener('pagehide', leave)
  window.removeEventListener('pageshow', resume)
})
</script>
<template>
  <Product v-if="phase === 'active'" />
  <view v-else class="app-shell">
    <view class="main">
      <view class="welcome">
        <text class="title">饭饭日记</text>
        <text class="intro" aria-live="polite">
          {{
            phase === 'busy'
              ? '另一个窗口正在使用饭饭日记。请在该窗口继续，或关闭它后重试。'
              : phase === 'unsupported'
                ? '当前环境无法保证单窗口写入。请使用支持 Web Locks 的安全浏览器环境。'
                : '正在检查本机写入权限…'
          }}
        </text>
        <button type="button" v-if="phase !== 'waiting'" class="primary" @click="enter">
          重试
        </button>
      </view>
    </view>
  </view>
</template>

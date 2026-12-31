<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { computed, ref, onMounted, onUnmounted } from 'vue'
import Product from './Product.vue'
import { publicRecipes } from '../data/recipes'
import { startAuth } from '../services/supabase'
const selected = ref('')
const term = ref('')
const matches = computed(() => publicRecipes.filter((r) => r.name.includes(term.value.trim())))
import { writer, type GatePhase } from '../services/writer'
const phase = ref<GatePhase | 'waiting' | 'unavailable'>('waiting')
const product = ref<InstanceType<typeof Product>>()
function enter() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    phase.value = 'unsupported'
    return
  }
  phase.value = 'waiting'
  try {
    writer.start(navigator.locks, (value) => {
      if (value === 'active') {
        try {
          startAuth()
        } catch {
          writer.stop()
          phase.value = 'unavailable'
          return
        }
      }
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
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', resume)
  }
  enter()
})
onUnmounted(() => {
  leave()
  if (typeof window !== 'undefined') {
    window.removeEventListener('pagehide', leave)
    window.removeEventListener('pageshow', resume)
  }
})
onShow(() => product.value?.refreshPage())
</script>
<template>
  <Product v-if="phase === 'active'" ref="product" />
  <view v-else class="app-shell">
    <view class="main">
      <view class="welcome">
        <text class="title">饭饭日记</text>
        <text class="intro" aria-live="polite">
          {{
            phase === 'busy'
              ? '另一个窗口正在使用饭饭日记。请在该窗口继续，或关闭它后重试。'
              : phase === 'unsupported'
                ? '当前环境不支持安全写入，仍可只读浏览公共菜谱。'
                : phase === 'unavailable'
                  ? '暂时无法启动登录，请检查浏览器存储权限后重试。'
                  : '正在检查本机写入权限…'
          }}
        </text>
        <button type="button" v-if="phase !== 'waiting'" class="primary" @click="enter">
          重试
        </button>
      </view>
      <view v-if="phase === 'unsupported' || phase === 'busy'" class="page">
        <text class="section-title">公共菜谱 · 只读</text>
        <input v-model="term" class="search" placeholder="搜索菜名" aria-label="搜索公共菜谱">
        <view v-if="!matches.length" class="empty" aria-live="polite">
          没有找到匹配的菜名，试试更短的关键词。
          <button type="button" class="light-button" @click="term = ''; selected = ''">清空搜索</button>
        </view>
        <view v-for="dish in matches" :key="dish.id" class="panel-card">
          <button
            type="button"
            class="light-button"
            @click="selected = selected === dish.id ? '' : dish.id"
          >
            {{ dish.name }} · {{ dish.minutes }} 分钟
          </button>
          <view v-if="selected === dish.id">
            <view>{{ dish.baseServings }} 人份</view>
            <view v-for="row in dish.ingredients" :key="row.ingredientId">
              {{ row.name }} {{ row.quantity == null ? '用量待定' : `${row.quantity}${row.unit}` }}
            </view>
            <view v-for="(step, i) in dish.steps" :key="i">{{ i + 1 }}. {{ step }}</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

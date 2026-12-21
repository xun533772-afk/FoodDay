<script setup lang="ts">
import { ref } from 'vue'
import { checkAuth } from '../services/probe'

const draftKey = 'foodday:p0:guest:v1'
const draft = ref('')
const state = ref('仅限本机，不会同步')
const image = ref('图片只在本机读取')
const url = import.meta.env.VITE_SUPABASE_URL || ''
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
const auth = ref(url && key ? '尚未检测' : '未配置公开参数')
const busy = ref(false)
try {
  draft.value = uni.getStorageSync(draftKey) || ''
} catch {
  state.value = '本机存储不可用'
}
function save() {
  try {
    uni.setStorageSync(draftKey, draft.value)
    state.value = '已保存到本机'
  } catch {
    state.value = '保存失败，请保留输入重试'
  }
}
function choose() {
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album'],
    success: ({ tempFiles }) => {
      const file = Array.isArray(tempFiles) ? tempFiles[0] : tempFiles
      image.value = file?.size ? `已读取 ${file.size} 字节` : '未取得文件大小'
    },
    fail: () => {
      image.value = '已取消或读取失败'
    },
  })
}
async function probe() {
  if (busy.value) return
  busy.value = true
  auth.value = await checkAuth(
    url,
    key,
    (endpoint, publicKey) =>
      new Promise((resolve, reject) => {
        uni.request({
          url: endpoint,
          header: { apikey: publicKey },
          timeout: 8000,
          success: resolve,
          fail: reject,
        })
      }),
  )
  busy.value = false
}
</script>
<template>
  <view class="wrap">
    <view class="brand">FOODDAY　/　阶段 0</view>
    <view class="title">饭饭日记</view>
    <view class="intro">技术验证页 · 请勿输入个人信息</view>
    <view class="panel">
      <view class="head">离线草稿</view>
      <input v-model="draft" placeholder="输入测试文字" :maxlength="80" @input="state = '尚未保存'">
      <button @click="save">保存测试草稿</button>
      <view class="note">{{ state }}</view>
    </view>
    <view class="panel">
      <view class="head">本地文件</view>
      <button class="light" @click="choose">选择测试图片</button>
      <view class="note">{{ image }}</view>
    </view>
    <view class="panel">
      <view class="head">Supabase Auth</view>
      <button v-if="url && key" class="light" :loading="busy" :disabled="busy" @click="probe">
        检测公开设置
      </button>
      <view class="note">{{ auth }}</view>
    </view>
  </view>
</template>
<style scoped>
.wrap {
  max-width: 480px;
  margin: auto;
  padding: calc(48px + var(--status-bar-height, 0px)) 20px 32px;
}
.brand {
  font-weight: 700;
  letter-spacing: 2px;
  font-size: 12px;
  color: #53744e;
}
.title {
  font-size: 32px;
  font-weight: 700;
  margin: 8px 0;
}
.intro,
.note {
  font-size: 14px;
  color: #58685a;
  line-height: 1.6;
}
.intro {
  margin-bottom: 24px;
}
.note {
  margin-top: 10px;
}
.panel {
  background: #fffefa;
  border: 1px solid #e6e4d9;
  border-radius: 20px;
  padding: 20px;
  margin-top: 14px;
}
.head {
  font-size: 18px;
  font-weight: 600;
}
input {
  background: #f8f5ee;
  border-radius: 10px;
  height: 46px;
  padding: 0 12px;
  margin-top: 14px;
  font-size: 16px;
}
button {
  background: #365843;
  color: white;
  font-size: 16px;
  line-height: 46px;
  margin-top: 14px;
  border-radius: 12px;
}
button::after {
  border: 0;
}
.light {
  background: #e8ede2;
  color: #365843;
}
</style>

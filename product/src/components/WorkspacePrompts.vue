<script setup lang="ts">
import { useRecipeStore } from '../recipe-store'
const book = useRecipeStore()
function names(ids: string[]) {
  return ids.map((id) => book.sourceFor(id)?.name).join('、') || '无'
}
function action(run: () => void) {
  book.dialog = null
  run()
}
</script>
<template>
  <view v-if="book.message" class="action-message" aria-live="polite">{{ book.message }}</view>
  <view v-if="book.dialog || book.showTransfer" class="e-overlay" @touchmove.stop>
    <view v-if="book.dialog" class="panel-card e-modal">
      <text class="section-title">{{ book.dialog.title }}</text>
      <view class="control-hint">{{ book.dialog.body }}</view>
      <button
        v-for="a in book.dialog.actions"
        :key="a.label"
        type="button"
        class="primary"
        :class="{ 'confirm-danger': a.danger }"
        @click="action(a.run)"
      >
        {{ a.label }}
      </button>
      <button type="button" class="light-button" @click="book.dialog = null">取消</button>
    </view>
    <view v-else class="panel-card e-modal transfer-panel">
      <text class="section-title">确认收藏差异</text>
      <view class="control-hint">{{ book.status ? '确认后逐条同步账号收藏，游客原列表不变。' : '仅处理本机保存的账号收藏。游客原列表不变，未连接云端同步。' }}</view>
      <view>仅游客 · {{ names(book.diff.localOnly) }}</view>
      <view>仅账号 · {{ names(book.diff.accountOnly) }}</view>
      <view>共同收藏 · {{ names(book.diff.common) }}</view>
      <button type="button" class="primary" @click="book.confirmTransfer('merge')">合并收藏</button
      ><button type="button" class="light-button" @click="book.confirmTransfer('keep-local')">
        使用本机收藏替换账号收藏
      </button><button
        type="button"
        class="light-button"
        @click="book.confirmTransfer('keep-account')"
      >
        保留账号收藏
      </button><button type="button" class="back-button" @click="book.showTransfer = false">
        暂不处理
      </button>
    </view>
  </view>
</template>

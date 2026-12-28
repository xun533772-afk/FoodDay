<script setup lang="ts">
import { useRecipeStore } from '../recipe-store'
const book = useRecipeStore()
function action(run: () => void) {
  book.dialog = null
  run()
}
</script>
<template>
  <view v-if="book.message" class="action-message" aria-live="polite">{{ book.message }}</view>
  <view v-if="book.dialog" class="e-overlay" @touchmove.stop>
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

  </view>
</template>

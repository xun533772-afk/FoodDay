<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Recipe } from '../domain/recipe-types'
const props = defineProps<{ recipe: Recipe; favorite: boolean; selected: boolean; coverUrl: string }>()
const emit = defineEmits<{ open: []; favorite: []; menu: [] }>()
const imageFailed = ref(false)
watch(() => props.coverUrl, () => { imageFailed.value = false })
</script>
<template>
  <view class="recipe-card-v020" :data-recipe-id="recipe.id">
    <button type="button" class="recipe-cover-button" :aria-label="`查看${recipe.name}`" @click="emit('open')">
      <image v-if="coverUrl && !imageFailed" class="recipe-cover" :src="coverUrl" mode="aspectFit" @error="imageFailed = true" />
      <view v-else class="recipe-cover-fallback"><text>{{recipe.scope==='private'?`私房 · ${recipe.name}`:'封面待补充'}}</text></view>
    </button>
    <view class="recipe-card-body">
      <view class="recipe-card-heading">
        <button type="button" class="recipe-name-button" @click="emit('open')"><text class="recipe-name">{{ recipe.name }}</text></button>
        <button type="button" class="favorite-button" :aria-pressed="favorite" :aria-label="favorite ? '取消收藏' : '收藏'" @click="emit('favorite')">{{ favorite ? '♥' : '♡' }}</button>
      </view>
      <view class="recipe-meta recipe-facts">
        <text class="cook-time time-pill"><text class="clock-mark" aria-hidden="true" />{{ recipe.minutes }} 分钟</text>
        <text class="recipe-kind">{{ recipe.category }} · {{ recipe.difficulty === 'easy' ? '简单' : '进阶' }}</text>
      </view>
      <view class="tag-row compact-tags"><text v-for="tag in recipe.tags" :key="tag" class="tag-pill">{{ tag }}</text></view>
      <button type="button" class="menu-action" :class="selected ? 'menu-action-selected' : ''" @click="emit('menu')">{{ selected ? '已加入 · 移除' : '+ 加入菜单' }}</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref,computed } from 'vue'
import { recipeCategories } from '../domain/recipes'
import { useRecipeStore } from '../recipe-store'
const book = useRecipeStore()
const expanded = ref(false)
const extras = computed(()=>book.allTags.filter(t => !['快手','减脂'].includes(t)))
const activeMore = computed(() => expanded.value || book.min || book.max || book.tags.some(t => extras.value.includes(t)))
</script>
<template>
  <view class="filters-panel">
    <view class="search-wrap">
      <view class="glyph glyph-search" aria-hidden="true" />
      <input v-model="book.query" class="search" aria-label="搜索菜名、食材或别名" placeholder="搜索菜名、食材或别名" confirm-type="search" />
    </view>
    <view class="tag-row categories" aria-label="菜谱分类">
      <button type="button" class="filter-chip" :class="{chosen: !book.category}" @click="book.category=null">全部</button>
      <button type="button" v-for="item in recipeCategories" :key="item" class="filter-chip" :class="{chosen: book.category===item}" @click="book.category=item">{{item}}</button>
    </view>
    <view class="tag-row shortcuts" aria-label="快捷筛选">
      <button type="button" v-if="book.library!=='favorites'" class="filter-chip" :class="{chosen:book.onlyFavorites}" @click="book.onlyFavorites=!book.onlyFavorites">♡ 收藏</button>
      <button type="button" v-for="tag in ['快手','减脂']" :key="tag" class="filter-chip" :class="{chosen:book.tags.includes(tag)}" @click="book.toggleTag(tag)">{{tag}}</button>
      <button type="button" class="filter-chip more-filters" :class="{chosen:activeMore}" @click="expanded=!expanded">{{ expanded ? '收起' : '更多筛选' }}</button>
    </view>
    <view v-if="expanded" class="extra-filters">
      <text class="filter-label">同时满足所选标签</text>
      <view class="tag-row"><button type="button" v-for="tag in extras" :key="tag" class="filter-chip" :class="{chosen:book.tags.includes(tag)}" @click="book.toggleTag(tag)">{{tag}}</button></view>
      <view class="minutes-field">用时<input type="number" v-model="book.min" placeholder="最短" />至<input type="number" v-model="book.max" placeholder="最长" />分钟</view>
    </view>
    <view v-else-if="book.min || book.max || book.tags.length" class="control-hint">{{book.tags.join(' · ')}} {{book.min ? `${book.min} 分钟起` : ''}} {{book.max ? `${book.max} 分钟内` : ''}}</view>
    <view v-if="book.badTime" class="invalid">请输入正整数分钟，最短用时不能超过最长用时。</view>
  </view>
</template>

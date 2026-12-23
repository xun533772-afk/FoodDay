<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Recipe } from '../domain/recipe-types'
import RecipeIngredientList from './RecipeIngredientList.vue'
import { useRecipeStore } from '../recipe-store'
const props = defineProps<{recipe:Recipe;coverUrl:string}>()
const book = useRecipeStore()
const imageFailed = ref(false)
const copyHint = ref(false)
watch(() => props.coverUrl, () => {imageFailed.value = false})
const mainIngredients = computed(() => book.needs.filter(item => !item.ingredient.isSeasoning))
const seasonings = computed(() => book.needs.filter(item => item.ingredient.isSeasoning))
const appetites = [{label:'偏小',value:0.8},{label:'正常',value:1},{label:'偏大',value:1.2}] as const
const portions = [{label:'小份',value:0.75},{label:'标准',value:1},{label:'大份',value:1.25}] as const
</script>
<template>
  <view class="recipe-detail" data-testid="recipe-detail">
    <view class="detail-topbar"><button type="button" class="back-button" @click="book.close()">← {{book.fromMenu?'返回菜单':'返回菜谱'}}</button><button type="button" v-if="book.sourceFor(recipe.id)" class="favorite-button detail-favorite" @click="book.favorite(recipe.id)">{{ book.favoriteIds.includes(recipe.id) ? '♥ 已收藏' : '♡ 收藏' }}</button></view>
    <view class="detail-hero">
      <view class="detail-cover-wrap"><image v-if="coverUrl && !imageFailed" class="detail-cover" :src="coverUrl" mode="aspectFit" @error="imageFailed = true" /><view v-else class="detail-cover-fallback"><text>{{recipe.scope==='private'?'我的私房菜':'封面待补充'}}</text></view></view>
      <view class="detail-summary"><text class="eyebrow">{{ recipe.category }}</text><text class="detail-title">{{ recipe.name }}</text><text class="detail-description">{{ recipe.description }}</text><view class="tag-row"><text v-for="tag in recipe.tags" :key="tag" class="tag-pill">{{ tag }}</text></view><view class="detail-meta-grid"><view class="meta-item"><text class="meta-label">烹饪时间</text><text class="meta-value">{{ recipe.minutes }} 分钟</text></view><view class="meta-item"><text class="meta-label">难度</text><text class="meta-value">{{ recipe.difficulty === 'easy' ? '简单' : '进阶' }}</text></view><view class="meta-item"><text class="meta-label">标准人数</text><text class="meta-value">{{ recipe.baseServings }} 人</text></view></view></view>
    </view>
    <view v-if="recipe.scope==='private' && !book.fromMenu" class="e-options private-actions"><button type="button" class="edit-private" @click="book.startEdit(recipe)">编辑菜谱</button><button type="button" class="danger delete-private" @click="book.deleteRecipe(recipe.id)">删除菜谱</button></view>
    <view class="current-hint">当前菜单「{{book.current.name}}」 · 保存人数或食量会同时调整菜单中其他菜品的用量，份量仅影响这道菜。</view>
    <view v-if="book.outdated" class="notice">菜单保留加入时的菜谱。要使用新版，请先从菜单移除再添加。</view>
    <view class="detail-controls panel-card">
      <view class="detail-control">
        <text class="filter-label">用餐人数</text>
        <input type="number" v-model="book.people" aria-label="用餐人数" />
        <text v-if="!book.valid" class="invalid">请输入 1–99 的整数</text>
      </view>
      <view class="detail-control">
        <text class="filter-label">食量 × {{book.appetite}}</text>
        <view class="choice-row"><button type="button" v-for="item in appetites" :key="item.value" class="filter-chip" :class="{chosen:book.appetite===item.value}" @click="book.appetite=item.value">{{item.label}}</button></view>
      </view>
      <view class="detail-control">
        <text class="filter-label">单菜份量 × {{book.portion}}</text>
        <view class="choice-row"><button type="button" v-for="item in portions" :key="item.value" class="filter-chip" :class="{chosen:book.portion===item.value}" @click="book.portion=item.value">{{item.label}}</button></view>
      </view>
    </view>
    <view class="detail-sections">
      <view class="panel-card">
        <text class="section-title">食材</text>
        <template v-if="book.valid">
          <RecipeIngredientList :items="mainIngredients" />
          <text class="section-title seasoning-title">调味料</text>
          <RecipeIngredientList :items="seasonings" />
          <view class="control-hint">仅估算这一道菜，未抵扣库存。按个等计数的食材向上取整，调味请酌量增减。</view>
        </template>
        <text v-else>填写有效人数后重新计算。</text>
      </view>
      <view class="panel-card">
        <text class="section-title">烹饪步骤</text>
        <view class="steps-list"><view v-for="(step,index) in recipe.steps" :key="step" class="step-row"><text class="step-number">{{index+1}}</text><text>{{step}}</text></view></view>
        <view class="nutrition-note"><text class="section-title">营养信息</text>{{recipe.nutrition.status === 'missing' ? '暂无可靠营养数据，当前不显示热量或营养数值。' : recipe.nutrition.note}}</view>
      </view>
    </view>
    <view class="detail-actions">
      <button type="button" class="primary" :disabled="!book.valid || (book.outdated && !book.fromMenu)" @click="book.changeMenu(recipe.id,true)">{{ book.picked.includes(recipe.id) ? '更新菜单份量' : '+ 加入当前菜单' }}</button>
      <button type="button" v-if="recipe.scope==='public'" class="light-button" @click="book.owner ? book.startEdit(recipe) : copyHint=true">复制为私人菜谱</button>
    </view>
    <view v-if="copyHint" class="notice">复制和私人菜谱编辑需要登录账号，游客模式下不会创建副本。</view>
  </view>
</template>

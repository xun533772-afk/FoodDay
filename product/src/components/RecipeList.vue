<script setup lang="ts">
import { useRecipeStore } from '../recipe-store'
import PrivateEditor from './PrivateEditor.vue'
import RecommendationCard from './RecommendationCard.vue'
import RecipeCard from './RecipeCard.vue'
import RecipeFilters from './RecipeFilters.vue'
import RecipeDetail from './RecipeDetail.vue'
const book = useRecipeStore()
const covers = import.meta.glob('../assets/recipes/*.{svg,jpg,png,webp}', {eager:true,query:'?url',import:'default'}) as Record<string,string>
function cover(path:string|null) { return path ? covers[path.replace(/^src\//,'../')] ?? '' : '' }
</script>
<template>
  <view v-if="$slots.featured" class="featured-grid">
    <slot
      v-for="item in book.catalog.slice(0, 4)"
      :key="item.id"
      name="featured"
      :item="item"
      :url="cover(item.cover.path)"
    />
  </view>
  <view v-else class="page recipe-page">
    <PrivateEditor v-if="book.editor" />
    <RecipeDetail v-else-if="book.recipe" :recipe="book.recipe" :cover-url="cover(book.recipe.cover.path)" />
    <template v-else>
      <view class="screen-heading">
        <view class="title-lockup">
          <view class="pot" aria-hidden="true"><view /></view>
          <text class="title small-title">{{ book.library === 'private' ? '私人菜谱' : book.library === 'favorites' ? '我的收藏' : '菜谱' }}</text>
        </view>
        <view class="kitchen-art" aria-hidden="true">
          <view class="herb" aria-hidden="true"><view /><view /><view /></view>
          <view class="utensils"><view /></view>
          <view class="tomato" />
        </view>
      </view>
      <view class="catalog-controls">
        <RecipeFilters />
        <view class="recipe-tools">
          <view class="library-bar e-options">
            <button type="button" :class="{chosen:book.library==='all'}" @click="book.switchLibrary('all')">全部菜谱</button>
            <button type="button" class="my-favorites" :class="{chosen:book.library==='favorites'}" @click="book.switchLibrary('favorites')">我的收藏</button>
            <button v-if="book.owner" type="button" class="my-private" :class="{chosen:book.library==='private'}" @click="book.switchLibrary('private')">私人菜谱</button>
            <button v-if="book.owner" type="button" class="create-private" @click="book.startEdit()">＋ 新建菜谱</button>
          </view>
          <button type="button" class="text-button" :disabled="book.awaitingWorkspace || !book.candidates.length" @click="book.randomRecipe">随机加一道</button>
        </view>
      </view>
      <view v-if="book.awaitingWorkspace" class="current-hint">可以先浏览公共菜谱，账号数据读取完成后再选菜。</view>
      <view v-else class="current-hint">加入「{{book.current.name}}」 · {{book.current.people}} 人 · 在采购页切换菜单</view>
      <RecommendationCard :cover-url="cover(book.suggestion?.cover.path??null)"/>
      <view class="result-bar catalog-count">
        <text>共 {{ book.matches.length }} 道 · 已选 {{ book.picked.length }} 道</text>
        <button type="button" class="clear-filter" @click="book.clearFilters">清空筛选条件</button>
      </view>
      <view v-if="book.matches.length" class="recipe-grid">
        <RecipeCard v-for="item in book.matches" :key="item.id" :recipe="item" :cover-url="cover(item.cover.path)"
          :favorite="book.favoriteIds.includes(item.id)" :selected="book.picked.includes(item.id)"
          @open="book.open(item.id)" @favorite="book.favorite(item.id)" @menu="book.changeMenu(item.id)" />
      </view>
      <view v-else-if="!book.badTime" class="empty" aria-live="polite">
        <template v-if="book.awaitingWorkspace && (book.library !== 'all' || book.onlyFavorites)">
          账号资料尚未读取完成，请稍后查看。
        </template>
        <template v-else-if="book.library === 'favorites' && !book.favoriteIds.length">
          还没有收藏。点击菜谱上的心形按钮即可收藏。
          <button type="button" class="light-button" @click="book.switchLibrary('all')">浏览全部菜谱</button>
        </template>
        <template v-else-if="book.library === 'private' && !book.space.recipes.length">
          还没有私人菜谱，可以新建或复制公共菜谱。
        </template>
        <template v-else>没有找到符合条件的菜谱。试试更短的菜名、其他食材，或清空筛选条件。</template>
      </view>
    </template>
  </view>
</template>

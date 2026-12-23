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
  <view class="page recipe-page">
    <PrivateEditor v-if="book.editor" />
    <RecipeDetail v-else-if="book.recipe" :recipe="book.recipe" :cover-url="cover(book.recipe.cover.path)" />
    <template v-else>
      <view class="page-heading">
        <view><view class="eyebrow">50 道家常菜谱</view><text class="title small-title">{{book.library==='private'?'私人菜谱':book.library==='favorites'?'我的收藏':'选一道菜'}}</text></view>
        <button type="button" class="text-button" @click="book.randomRecipe">随机加一道</button>
      </view>
      <view class="library-bar e-options"><button type="button" :class="{chosen:book.library==='all'}" @click="book.switchLibrary('all')">全部菜谱</button><button type="button" class="my-favorites" :class="{chosen:book.library==='favorites'}" @click="book.switchLibrary('favorites')">我的收藏</button><button v-if="book.owner" type="button" class="my-private" :class="{chosen:book.library==='private'}" @click="book.switchLibrary('private')">私人菜谱</button><button v-if="book.owner" type="button" class="create-private" @click="book.startEdit()">＋ 新建菜谱</button></view>
      <view class="current-hint">加入「{{book.current.name}}」 · {{book.current.people}} 人 · 在采购页切换菜单</view>
      <RecipeFilters />
      <RecommendationCard :cover-url="cover(book.suggestion?.cover.path??null)"/>
      <view class="result-bar"><text>共 {{ book.matches.length }} 道 · 已选 {{ book.picked.length }} 道</text><button type="button" class="clear-filter" @click="book.clearFilters">清空筛选条件</button></view>
      <view v-if="book.matches.length" class="recipe-grid">
        <RecipeCard v-for="item in book.matches" :key="item.id" :recipe="item" :cover-url="cover(item.cover.path)"
          :favorite="book.favoriteIds.includes(item.id)" :selected="book.picked.includes(item.id)"
          @open="book.open(item.id)" @favorite="book.favorite(item.id)" @menu="book.changeMenu(item.id)" />
      </view>
      <view v-else class="empty">{{book.library==='favorites'&&!book.favoriteIds.length?'还没有收藏。点击菜谱上的心形按钮即可收藏。':book.library==='private'&&!book.space.recipes.length?'还没有私人菜谱，可以新建或复制公共菜谱。':'没有找到符合条件的菜谱。试试其他食材，或清空筛选条件。'}}</view>
    </template>
  </view>
</template>

<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {useRecipeStore} from '../recipe-store'
defineProps<{coverUrl:string}>()
const book=useRecipeStore()
const failed=ref(false)
watch(()=>book.suggestion,()=>{failed.value=false})
const reason=computed(()=>{
 if(book.badTime)return '时间范围无效，请修改分钟数。'
 if(book.matches.length)return '符合条件的菜都已加入当前菜单。试试其他分类或放宽筛选。'
 if(book.library==='private'&&!book.space.recipes.length)return '还没有私人菜谱，试试全部菜谱。'
 if((book.onlyFavorites||book.library==='favorites')&&!book.favoriteIds.length)return '还没有收藏，先收藏喜欢的菜或返回全部菜谱。'
 const conditions=[book.query,book.category,...book.tags,book.min&&`${book.min} 分钟起`,book.max&&`${book.max} 分钟内`].filter(Boolean)
 return `没有同时符合${conditions.length?`「${conditions.join('、')}」`:'当前筛选'}的菜。请调整上方筛选条件。`
})
function add(){const id=book.suggestion?.id;if(id&&!book.picked.includes(id))book.changeMenu(id)}
</script>
<template>
 <view class="recommend-panel">
  <view class="e-row">
   <view><text class="strong">{{book.recommending?'随机推荐':'今天吃什么？'}}</text><view class="control-hint">按当前筛选 · 排除已选 · {{book.candidates.length}} 道可选</view></view>
   <button v-if="!book.recommending" type="button" class="light-button suggest-start" @click="book.shuffle">随机推荐</button>
   <button v-else type="button" class="light-button" @click="book.recommending=false">收起推荐</button>
  </view>
  <template v-if="book.recommending">
   <view v-if="book.suggestion" class="suggest-card">
    <image v-if="coverUrl&&!failed" class="suggest-image" :src="coverUrl" mode="aspectFit" @error="failed=true" />
    <view v-else class="suggest-image">家常菜</view>
    <view><text class="suggest-name">{{book.suggestion.name}}</text><view class="control-hint">{{book.suggestion.category}} · {{book.suggestion.minutes}} 分钟 · {{book.current.people}} 人用餐</view><text class="control-hint">{{book.suggestion.tags.join(' · ')}}</text></view>
    <view class="suggest-actions">
     <button type="button" class="light-button suggest-detail" @click="book.open(book.suggestion.id)">看详情</button>
     <button v-if="book.candidates.length>1" type="button" class="light-button shuffle" @click="book.shuffle">换一换</button>
     <button type="button" class="primary suggest-add" @click="add">加入菜单</button>
    </view>
    <text v-if="book.candidates.length===1" class="control-hint">仅剩这道菜，调整条件可查看更多。</text>
   </view>
   <view v-else class="no-suggestion">{{reason}}</view>
  </template>
 </view>
</template>

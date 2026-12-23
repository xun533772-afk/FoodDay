<script setup lang="ts">
import {finalInput} from './final-input'
import {computed,ref,watch} from 'vue'
import {useRecipeStore} from '../recipe-store'
import {meals,applySettings,type Draft,type Settings} from '../domain/workspace'
import ShoppingList from './ShoppingList.vue'
import DraftDish from './DraftDish.vue'
import {useFooddayStore} from '../stores'
const app=useFooddayStore()
const book=useRecipeStore()
const creating=ref(false),error=ref('')
const appetites=[0.8,1,1.2] as const
const hasShopping=computed(()=>book.menu.length>0 || (book.current.shopping?.extras?.length ?? 0)>0)
function fields(d:Draft){return {name:d.name,mealDate:d.mealDate,mealType:d.mealType,people:String(d.people),appetiteFactor:d.appetiteFactor}}
const form=ref(fields(book.current)),editing=ref(false)
let initial=''
watch(form,()=>{book.dirty=editing.value&&initial!==JSON.stringify(form.value);error.value=''}, {deep:true,flush:'sync'})
function start(add=false){creating.value=add;editing.value=true;const data=fields(add?book.blankDraft():book.current);initial=JSON.stringify(data);form.value=data;book.scroll()}
function cancel(){editing.value=false;book.dirty=false;error.value=''}
function save(){try{
 const settings:Settings={...form.value,people:Number(form.value.people)}
 const draft=creating.value?book.blankDraft():book.current
 const changes:Partial<Settings>={...settings}
 if(draft.people===settings.people)delete changes.people
 if(draft.appetiteFactor===settings.appetiteFactor)delete changes.appetiteFactor
 applySettings(draft,changes,'keep')
 book.adjusted(draft,changes,d=>{if(creating.value?book.createDraft(d):book.saveDraft(d)){cancel();book.scroll()}})
}catch(e){error.value=(e as Error).message}}
</script>
<template>
 <view class="page studio drafts-page">
  <view class="eyebrow">采购准备 · 仅保存在本机</view>
  <view class="e-row"><text class="title small-title">{{editing?(creating?'新建菜单':'编辑菜单'):'采购清单'}}</text><button v-if="!editing" type="button" class="light-button new-draft" @click="start(true)">＋ 新建菜单</button></view>
  <view v-if="editing" class="panel-card draft-form e-fields">
   <view>菜单名称<input v-model="form.name" @blur="form.name=finalInput($event,form.name)" class="draft-name" placeholder="如 周末家宴" maxlength="80"/></view>
   <view class="e-pair"><view>用餐日期<picker mode="date" :value="form.mealDate" @change="form.mealDate=($event as CustomEvent).detail.value"><view class="e-picker">{{form.mealDate}} ▾</view></picker></view><view>人数<input type="number" class="draft-people" v-model="form.people" @blur="form.people=finalInput($event,form.people)" placeholder="1–99"/></view></view>
   <view>餐别<view class="e-options"><button type="button" v-for="(label,k) in meals" :key="k" :class="{chosen:form.mealType===k}" @click="form.mealType=k">{{label}}</button></view></view>
   <view>食量<view class="e-options"><button type="button" v-for="(a,i) in appetites" :key="a" :class="{chosen:form.appetiteFactor===a}" @click="form.appetiteFactor=a">{{['偏小','正常','偏大'][i]}} × {{a}}</button></view></view>
   <view v-if="error" class="invalid">{{error}}</view><view class="e-actions"><button type="button" class="light-button" @click="book.guard(cancel)">取消</button><button type="button" class="primary save-draft" @click="save">保存菜单</button></view>
  </view>
  <view v-else class="draft-layout">
   <view class="draft-list"><button v-for="d in book.space.drafts" :key="d.id" type="button" class="draft-tile" :class="{current:d.id===book.current.id}" @click="book.selectDraft(d.id)"><text class="muted">{{d.id===book.current.id?'● 当前菜单':'切换菜单'}} · {{d.items.length}} 道</text><text class="strong">{{d.name}}</text><text class="muted">{{d.mealDate}} · {{meals[d.mealType]}} · {{d.people}} 人</text></button></view>
   <view class="panel-card current-draft" :key="book.current.id">
    <text class="section-title">{{book.current.name}}</text><view class="control-hint">{{book.current.mealDate}} · {{meals[book.current.mealType]}} · {{book.menu.length}} 道菜 · {{book.current.people}} 人 · 食量 × {{book.current.appetiteFactor}}</view>
    <view class="e-options"><button type="button" class="edit-draft" @click="start()">编辑菜单</button><button type="button" class="danger delete-draft" @click="book.deleteDraft">删除草稿</button></view>
    <ShoppingList v-if="hasShopping" />
    <view id="dish-management" class="section-title">菜单菜品 · {{book.menu.length}} 道</view>
    <DraftDish v-for="item in book.menu" :key="item.recipeId" :dish="item"/>
    <view v-if="!book.menu.length" class="empty">还没有选菜。去菜谱页搜索并加入菜单。</view>
    <button type="button" class="primary pick-more" @click="book.close(false);app.tab='recipes'">继续选菜</button>
   </view>
  </view>
 </view>
</template>

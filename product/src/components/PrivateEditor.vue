<script setup lang="ts">
import {ref,watch} from 'vue'
import {useRecipeStore} from '../recipe-store'
import {formFor,foodRow,buildPrivate} from '../domain/private-recipes'
import {ingredientUnits} from '../domain/ingredients'
import {recipeCategories} from '../domain/recipes'
const book=useRecipeStore(),source=book.editor?.source
const form=ref(formFor(source)),error=ref('')
const initial=JSON.stringify(form.value)
watch(form,()=>{book.dirty=JSON.stringify(form.value)!==initial;error.value=''}, {deep:true,flush:'sync'})
function move<T>(rows:T[],index:number,offset:number){const [row]=rows.splice(index,1);rows.splice(index+offset,0,row)}
function leave(){book.guard(()=>{book.editor=null;book.scroll()})}
function save(){try{book.saveRecipe(buildPrivate(book.owner??'',form.value,source))}catch(e){error.value=(e as Error).message}}
</script>
<template>
 <view class="studio editor-page">
  <view class="e-row"><button type="button" class="back-button editor-cancel" @click="leave">← 返回</button><text class="muted">仅当前账号 · {{ book.status ? '按账号同步' : '本机保存' }}</text></view>
  <text class="title small-title">{{source?.scope==='private'?'编辑私人菜谱':source?'复制为私人菜谱':'新建私人菜谱'}}</text>
  <view v-if="source?.scope==='public'" class="control-hint">来自公共菜谱「{{source.name}}」，修改只影响这份副本。</view>
  <view class="editor-layout">
   <view class="panel-card e-fields">
    <text class="section-title">基本资料</text>
    <view>菜名<input v-model="form.name" class="edit-name" maxlength="80" placeholder="给这道菜起个名字"/></view>
    <view>描述<textarea v-model="form.description" maxlength="1000" auto-height placeholder="做法特色或小贴士（选填）"/></view>
    <view>主分类<view class="e-options"><button type="button" v-for="c in recipeCategories" :key="c" :class="{chosen:form.category===c}" @click="form.category=c">{{c}}</button></view></view>
    <view>标签<input v-model="form.tags" class="edit-tags" placeholder="家常、快手，用顿号分开"/></view>
    <view class="e-pair"><view>标准人数<input v-model="form.servings" type="number" class="edit-servings" placeholder="1–99"/></view><view>用时（分钟）<input v-model="form.minutes" type="number" class="edit-minutes" placeholder="如 20"/></view></view>
    <view>烹饪难度<view class="e-options"><button type="button" :class="{chosen:form.difficulty==='easy'}" @click="form.difficulty='easy'">简单</button><button type="button" :class="{chosen:form.difficulty==='medium'}" @click="form.difficulty='medium'">进阶</button></view></view>
    <text class="muted">暂用文字封面，私人图片上传将在 V0.6.0 开放。</text>
   </view>
   <view class="e-stack">
    <view class="panel-card"><text class="section-title">食材与调味料</text>
     <view v-for="(row,i) in form.ingredients" :key="row.key" class="e-item food-field">
      <view class="e-row"><text class="seq">{{i+1}}</text><view class="e-options"><button type="button" :disabled="i===0" @click="move(form.ingredients,i,-1)">上移</button><button type="button" :disabled="i===form.ingredients.length-1" @click="move(form.ingredients,i,1)">下移</button><button type="button" class="danger" @click="form.ingredients.splice(i,1)">删除</button></view></view>
      <input class="food-name" v-model="row.name" placeholder="食材名称"/>
      <view class="e-pair"><input v-if="!['适量','少许'].includes(row.unit)" class="food-amount" v-model="row.amount" type="digit" placeholder="用量"/><text v-else class="muted">按口味添加</text><picker :range="ingredientUnits" :value="ingredientUnits.indexOf(row.unit)" @change="row.unit=ingredientUnits[Number(($event as CustomEvent).detail.value)]"><view class="e-picker">{{row.unit}} ▾</view></picker></view>
      <view class="e-row"><text>作为调味料</text><switch color="#365843" :checked="row.seasoning" @change="row.seasoning=Boolean(($event as CustomEvent).detail.value)" /></view>
     </view><button type="button" class="light-button add-food" @click="form.ingredients.push(foodRow())">＋ 添加食材</button>
    </view>
    <view class="panel-card"><text class="section-title">烹饪步骤</text>
     <view v-for="(_,i) in form.steps" :key="i" class="e-item step-field"><view class="e-row"><text class="seq">{{i+1}}</text><view class="e-options"><button type="button" :disabled="i===0" @click="move(form.steps,i,-1)">上移</button><button type="button" :disabled="i===form.steps.length-1" @click="move(form.steps,i,1)">下移</button><button type="button" class="danger" @click="form.steps.splice(i,1)">删除</button></view></view><textarea auto-height maxlength="2000" v-model="form.steps[i]" placeholder="描述这一步的做法"/></view>
     <button type="button" class="light-button add-step" @click="form.steps.push('')">＋ 添加步骤</button>
    </view>
   </view>
  </view>
  <view v-if="error" class="invalid">{{error}}</view><view class="e-actions"><button type="button" class="light-button" @click="leave">取消</button><button type="button" class="primary save-recipe" @click="save">保存私人菜谱</button></view>
 </view>
</template>

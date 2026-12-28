<script setup lang="ts">
import { onMounted,onUnmounted } from 'vue'
import MenuDrafts from '../components/MenuDrafts.vue'
import WorkspacePrompts from '../components/WorkspacePrompts.vue'
import { useFooddayStore } from '../stores'
import RecipeList from '../components/RecipeList.vue'
import { useRecipeStore } from '../recipe-store'
const book = useRecipeStore()
const store = useFooddayStore()
onMounted(() => store.init())
const nav = [{ id: 'home', label: '首页', icon: '⌂' }, { id: 'recipes', label: '菜谱', icon: '▦' }, { id: 'shopping', label: '采购', icon: '✓' }, { id: 'ledger', label: '账本', icon: '¥' }, { id: 'mine', label: '我的', icon: '☺' }] as const
function to(tab:string){book.guard(()=>{book.close(false);store.tab=tab})}
function leaving(event:BeforeUnloadEvent){if(book.dirty){event.preventDefault();event.returnValue=''}}
onMounted(()=>{if(typeof window!=='undefined')window.addEventListener('beforeunload',leaving)})
onUnmounted(()=>{if(typeof window!=='undefined')window.removeEventListener('beforeunload',leaving)})
</script>
<template>
  <view class="app-shell">
    <view class="topbar"><view class="brand">FOODDAY <text>·</text> V0.2.0</view><view class="account">游客体验版</view></view>
    <view class="main" :key="book.owner || 'guest'">
      <view v-if="book.warning" class="invalid">{{book.warning}}</view>
      <view v-if="store.tab === 'home'" class="welcome">
        <view class="eyebrow">今天也好好吃饭</view><text class="title">饭饭日记</text>
        <text class="intro">从 50 道家常菜里，挑一道今天想吃的。游客收藏、当前菜单和偏好保存在当前设备。</text>
        <button type="button" class="primary hero-button" @click="to('recipes')">开始点菜 <text v-if="book.menu.length">· 已选 {{ book.menu.length }} 道</text></button>
        <view class="cards"><button type="button" class="shortcut" @click="to('recipes')"><text class="strong">浏览菜谱</text><text>搜索、筛选并查看详情</text></button><button type="button" class="shortcut" @click="to('shopping')"><text class="strong">当前菜单</text><text>{{ book.menu.length }} 道菜</text></button></view>
        <view class="notice">体验数据只保存在此浏览器中。此版本不提供登录或云端同步。</view>
      </view>
      <RecipeList v-else-if="store.tab === 'recipes'" />
      <MenuDrafts v-else-if="store.tab === 'shopping'" />
      <view v-else-if="store.tab === 'ledger'" class="page"><view class="eyebrow">账本</view><text class="title small-title">从真实记录开始</text><view class="empty">当前没有采购或做饭流水。V0.2.0 不生成示例金额，也不把未知价格显示为 0。</view><view class="notice">真实采购记账和做饭成本属于后续范围。</view></view>
      <view v-else class="page mine"><view class="eyebrow">本机偏好</view><text class="title small-title">游客体验版</text><view class="panel-card"><view class="pref-row"><text>默认用餐人数</text><input v-model="store.prefs.people" type="number" min="1" max="99"/></view><view class="pref-row"><text>食量系数</text><picker :range="['小食量（0.8）', '正常（1.0）', '大食量（1.2）']" :value="store.prefs.appetite === 80 ? 0 : store.prefs.appetite === 120 ? 2 : 1" @change="store.prefs.appetite = [80, 100, 120][Number(($event as CustomEvent).detail.value)]"><view class="picker-value">{{ store.prefs.appetite === 80 ? '小食量' : store.prefs.appetite === 120 ? '大食量' : '正常' }}</view></picker></view><view class="pref-row"><text>人均外卖参考价（元）</text><input v-model="store.prefs.price" placeholder="可不填"/></view><view class="pref-row check-row"><text>自动加入库存</text><switch :checked="store.prefs.stock" @change="store.prefs.stock = Boolean(($event as CustomEvent).detail.value)"/></view><button type="button" class="primary" @click="store.saveSettings">保存偏好</button><text class="status">{{ store.settingsMessage }}</text></view>
      </view>
    </view>
    <WorkspacePrompts />
    <view class="bottom-nav"><button type="button" v-for="item in nav" :key="item.id" :class="store.tab === item.id ? 'active' : ''" @click="to(item.id)"><text class="nav-icon">{{ item.icon }}</text><text>{{ item.label }}</text></button></view>
  </view>
</template>

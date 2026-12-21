<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useFooddayStore } from '../stores'

const store = useFooddayStore()
onMounted(() => store.init())
const nav = [
  { id: 'home', label: '首页', icon: '⌂' },
  { id: 'recipes', label: '菜谱', icon: '▦' },
  { id: 'shopping', label: '采购', icon: '✓' },
  { id: 'ledger', label: '账本', icon: '¥' },
  { id: 'mine', label: '我的', icon: '☺' },
] as const
const menuNames = computed(() => store.pickedDishes().map((dish) => dish.name).join('、'))
function to(tab: string) { store.tab = tab }
</script>
<template>
  <view class="app-shell">
    <view class="topbar"><view class="brand">FOODDAY <text>·</text> V0.1.0</view><view class="account">{{ store.session?.user.email || '游客模式' }}</view></view>
    <view class="main">
      <view v-if="store.tab === 'home'" class="welcome">
        <view class="eyebrow">今天也好好吃饭</view><text class="title">饭饭日记</text>
        <text class="intro">先从一道喜欢的菜开始。游客菜单和偏好保存在当前设备。</text>
        <button class="primary hero-button" @click="to('recipes')">开始点菜 <text v-if="store.picked.length">· 已选 {{ store.picked.length }} 道</text></button>
        <view class="cards"><button class="shortcut" @click="to('recipes')"><text class="strong">浏览菜谱</text><text>搜索并加入临时菜单</text></button><button class="shortcut" @click="to('shopping')"><text class="strong">当前菜单</text><text>{{ store.picked.length }} 道菜</text></button></view>
        <view class="notice">{{ store.pagesDemo ? "FoodDay V0.1.0 · 游客体验版。账号登录和云端同步将在正式网页认证方案完成后开放。" : "V0.1.0 正在开发：菜谱名称已就绪；食材、用量、步骤和图片尚未录入，暂不生成采购建议。" }}</view>
      </view>
      <view v-else-if="store.tab === 'recipes'" class="page">
        <view class="page-heading"><view><view class="eyebrow">50 道确认菜名</view><text class="title small-title">选一道菜</text></view><button class="text-button" @click="store.randomDish">随机推荐</button></view>
        <input class="search" v-model="store.query" placeholder="搜索菜名" confirm-type="search" />
        <view class="menu-summary">已选 {{ store.picked.length }} 道 · 仅保存在本机</view>
        <view class="recipe-grid"><view v-for="dish in store.filteredDishes()" :key="dish.id" class="recipe-card"><view class="recipe-art">饭</view><view class="recipe-info"><text class="strong">{{ dish.name }}</text><text class="muted">配方资料待录入</text><button :class="store.picked.includes(dish.id) ? 'selected' : 'add'" @click="store.toggleDish(dish.id)">{{ store.picked.includes(dish.id) ? '已加入 · 移除' : '+ 加入菜单' }}</button></view></view></view>
        <view v-if="!store.filteredDishes().length" class="empty">没有找到匹配菜名，试试缩短关键词。</view>
      </view>
      <view v-else-if="store.tab === 'shopping'" class="page"><view class="eyebrow">游客临时菜单</view><text class="title small-title">采购准备</text><text class="intro">已选 {{ store.picked.length }} 道菜{{ menuNames ? `：${menuNames}` : '' }}</text><view v-if="store.picked.length" class="menu-list"><view v-for="dish in store.pickedDishes()" :key="dish.id" class="menu-row"><text>{{ dish.name }}</text><button class="remove" @click="store.toggleDish(dish.id)">移除</button></view></view><view v-else class="empty">还没有选菜。去菜谱页搜索并加入菜单。</view><view class="notice">菜谱食材和用量尚未录入，所以现在不能真实合并采购量。完整采购清单在 V0.2.0 实现。</view><button class="light-button" @click="to('recipes')">继续选菜</button></view>
      <view v-else-if="store.tab === 'ledger'" class="page"><view class="eyebrow">账本</view><text class="title small-title">从真实记录开始</text><view class="empty">当前没有采购或做饭流水。V0.1.0 不生成示例金额，也不把未知价格显示为 0。</view><view class="notice">真实采购记账和做饭成本将在后续阶段实现。</view></view>
      <view v-else class="page mine"><view class="eyebrow">我的账号</view><text class="title small-title">{{ store.session ? "账号与偏好" : store.pagesDemo ? "游客体验版" : "登录或注册" }}</text>
        <view v-if="store.recoveryPending" class="panel"><text class="strong">设置新密码</text><input v-model="store.recoveryPassword" password placeholder="至少 8 个字符" autocomplete="new-password"/><button class="primary" :disabled="store.busy" @click="store.updatePassword">更新密码</button></view>
        <template v-else><view class="panel"><text v-if="store.session" class="status">已登录：{{ store.session.user.email }}</text><text v-else-if="store.pagesDemo" class="strong">FoodDay V0.1.0 · 游客体验版</text><view class="pref-row"><text>默认用餐人数</text><input v-model="store.prefs.people" type="number" min="1" max="99"/></view><view class="pref-row"><text>食量系数</text><picker :range="['小食量（0.8）', '正常（1.0）', '大食量（1.2）']" :value="store.prefs.appetite === 80 ? 0 : store.prefs.appetite === 120 ? 2 : 1" @change="store.prefs.appetite = [80, 100, 120][Number(($event as CustomEvent).detail.value)]"><view class="picker-value">{{ store.prefs.appetite === 80 ? "小食量" : store.prefs.appetite === 120 ? "大食量" : "正常" }}</view></picker></view><view class="pref-row"><text>人均外卖参考价（元）</text><input v-model="store.prefs.price" placeholder="可不填"/></view><view class="pref-row check-row"><text>自动加入库存</text><switch :checked="store.prefs.stock" @change="store.prefs.stock = Boolean(($event as CustomEvent).detail.value)"/></view><button class="primary" :disabled="store.busy" @click="store.saveSettings">保存偏好</button><text class="status">{{ store.settingsMessage }}</text><button v-if="store.session" class="light-button" @click="store.signOut">退出登录</button></view><view v-if="store.pagesDemo" class="notice">当前版本支持游客体验及本地数据保存，账号登录和云端同步将在正式网页认证方案完成后开放。</view></template>
        <view v-if="!store.session && !store.pagesDemo" class="panel"><view class="mode-tabs"><button @click="store.setAuthMode('login')">登录</button><button @click="store.setAuthMode('signup')">注册</button><button @click="store.setAuthMode('recover')">忘记密码</button></view><input v-model="store.authEmail" type="text" placeholder="邮箱地址" autocomplete="email"/><input v-if="store.authMode !== 'recover'" v-model="store.authPassword" password placeholder="密码（至少 8 位）" autocomplete="current-password"/><button class="primary" :disabled="store.busy" @click="store.authenticate">{{ store.busy ? "处理中…" : store.authMode === "login" ? "邮箱登录" : store.authMode === "signup" ? "创建账号" : "发送重置邮件" }}</button><text class="status">{{ store.authMessage }}</text></view>
      </view>
    </view>
    <view class="bottom-nav"><button v-for="item in nav" :key="item.id" :class="store.tab === item.id ? 'active' : ''" @click="to(item.id)"><text class="nav-icon">{{ item.icon }}</text><text>{{ item.label }}</text></button></view>
  </view>
</template>
<style>
.app-shell {
  --fd-bg: #f8f5ee;
  --fd-surface: #fffefa;
  --fd-surface-muted: #f1f3ea;
  --fd-border: #e5e1d6;
  --fd-border-strong: #d6dccd;
  --fd-ink: #304538;
  --fd-ink-soft: #647468;
  --fd-green: #365843;
  --fd-green-deep: #2d4b38;
  --fd-green-soft: #e8ede2;
  --fd-gold: #be9860;
  --fd-danger: #9a6252;
  --fd-radius-sm: 10px;
  --fd-radius-md: 16px;
  --fd-radius-lg: 22px;
  --fd-shadow: 0 12px 34px rgba(56, 75, 58, .08);
  --fd-content: 1320px;
  --fd-nav-width: 208px;
  --fd-gap: clamp(16px, 2vw, 28px);
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--fd-ink);
  background: var(--fd-bg);
}

* { box-sizing: border-box; }
html, body { margin: 0; min-width: 320px; background: var(--fd-bg); }
body { overflow-x: hidden; }
button, input { font: inherit; }
button { border: 0; cursor: pointer; }
button:focus-visible, input:focus-visible { outline: 3px solid rgba(54, 88, 67, .24); outline-offset: 2px; }

.app-shell {
  min-height: 100dvh;
  padding-bottom: calc(92px + env(safe-area-inset-bottom));
  background: radial-gradient(circle at top right, rgba(232, 237, 226, .5), transparent 32rem), var(--fd-bg);
}
.topbar {
  min-height: 72px;
  padding: 0 max(18px, calc((100vw - var(--fd-content)) / 2));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid var(--fd-border);
  background: rgba(255, 254, 250, .94);
}
.brand { font-size: 14px; font-weight: 800; letter-spacing: 1.8px; color: var(--fd-green); white-space: nowrap; }
.brand text { color: var(--fd-gold); }
.account { max-width: min(42vw, 360px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--fd-ink-soft); font-size: 13px; }
.main { width: min(var(--fd-content), 100%); margin: 0 auto; padding: clamp(28px, 5vw, 64px) clamp(18px, 3vw, 42px) 48px; }
.welcome { max-width: 920px; margin: clamp(20px, 5vw, 56px) auto; }
.eyebrow { color: #71866f; font-size: 12px; font-weight: 750; letter-spacing: 1.6px; line-height: 1.4; }
.title { display: block; margin: 8px 0 14px; color: var(--fd-green-deep); font-size: clamp(32px, 5vw, 58px); font-weight: 760; line-height: 1.14; letter-spacing: -.02em; }
.small-title { font-size: clamp(30px, 4vw, 42px); }
.intro { display: block; max-width: 680px; color: var(--fd-ink-soft); line-height: 1.75; }
.primary, .light-button { min-height: 46px; border-radius: var(--fd-radius-sm); padding: 12px 18px; font-weight: 700; transition: transform .16s ease, box-shadow .16s ease, background .16s ease; }
.primary { color: #fff; background: var(--fd-green); box-shadow: 0 8px 18px rgba(54, 88, 67, .16); }
.light-button { margin-top: 16px; color: var(--fd-green); background: var(--fd-green-soft); }

.primary:disabled { cursor: wait; opacity: .55; }
.hero-button { width: min(100%, 440px); margin: 26px 0 22px; }
.cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--fd-gap); max-width: 760px; }
.shortcut { min-height: 112px; padding: 22px; border: 1px solid var(--fd-border); border-radius: var(--fd-radius-lg); background: var(--fd-surface); text-align: left; color: var(--fd-ink); box-shadow: var(--fd-shadow); transition: transform .16s ease, box-shadow .16s ease; }
.shortcut:hover { box-shadow: 0 16px 38px rgba(56, 75, 58, .12); }
.strong { display: block; font-weight: 700; }
.shortcut text + text, .muted, .status, .menu-summary { display: block; margin-top: 7px; color: #718075; font-size: 13px; line-height: 1.5; }
.notice { margin-top: 22px; padding: 15px 17px; border: 1px solid #dfe5d8; border-radius: var(--fd-radius-md); background: var(--fd-surface-muted); color: #526651; font-size: 13px; line-height: 1.65; }
.page { max-width: 1100px; margin: 0 auto; }
.page-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; margin-bottom: 6px; }
.text-button { min-height: 42px; padding: 10px 13px; border-radius: var(--fd-radius-sm); background: transparent; color: var(--fd-green); font-weight: 700; white-space: nowrap; }
.primary:hover, .light-button:hover, .shortcut:hover, .text-button:hover { transform: translateY(-1px); }

.search, .panel input, .pref-row input { width: 100%; min-height: 50px; margin: 12px 0; padding: 12px 15px; border: 1px solid var(--fd-border); border-radius: var(--fd-radius-sm); background: var(--fd-surface); color: var(--fd-ink); }
.search { margin-top: 20px; box-shadow: 0 4px 14px rgba(56, 75, 58, .04); }
.recipe-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--fd-gap); margin-top: 18px; }
.recipe-card { display: flex; min-width: 0; min-height: 132px; overflow: hidden; border: 1px solid var(--fd-border); border-radius: var(--fd-radius-md); background: var(--fd-surface); box-shadow: 0 7px 20px rgba(56, 75, 58, .05); }
.recipe-art { width: 72px; flex: 0 0 72px; display: grid; place-items: center; background: linear-gradient(145deg, #edf1e8, #e1e9db); color: #70876e; font-size: 26px; }
.recipe-info { min-width: 0; flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 15px; }
.recipe-info .strong { overflow-wrap: anywhere; }
.add, .selected { min-height: 32px; margin-top: auto; padding: 6px 10px; border-radius: 8px; background: var(--fd-green); color: #fff; font-size: 12px; line-height: 1.2; }
.selected { background: var(--fd-green-soft); color: var(--fd-green); }
.empty { padding: 24px; border: 1px dashed var(--fd-border-strong); border-radius: var(--fd-radius-md); background: rgba(255, 254, 250, .72); color: #788278; line-height: 1.65; }
.menu-list, .panel { padding: clamp(16px, 2vw, 24px); border: 1px solid var(--fd-border); border-radius: var(--fd-radius-md); background: var(--fd-surface); box-shadow: var(--fd-shadow); }
.menu-list { margin-top: 18px; }
.menu-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 50px; padding: 10px 0; border-bottom: 1px solid #efede6; }
.menu-row:last-child { border-bottom: 0; }
.remove { flex: 0 0 auto; min-height: 38px; padding: 8px 10px; border-radius: 8px; background: transparent; color: var(--fd-danger); }
.panel { margin: 20px 0; }
.mode-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.mode-tabs button { min-height: 42px; border-radius: 9px; background: #f2f0e8; color: #526651; }
.pref-row { margin-top: 16px; }
.pref-row input { margin: 7px 0 0; }
.check-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.picker-value { min-height: 50px; padding: 14px; border: 1px solid var(--fd-border); border-radius: var(--fd-radius-sm); background: var(--fd-surface); }
.bottom-nav { position: fixed; z-index: 5; right: 0; bottom: 0; left: 0; min-height: 78px; display: flex; justify-content: center; gap: clamp(4px, 4vw, 46px); padding: 8px 12px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--fd-border); background: rgba(255, 254, 250, .97); box-shadow: 0 -8px 26px rgba(56, 75, 58, .07); }
.bottom-nav button { min-width: 56px; min-height: 54px; padding: 5px 9px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border-radius: 12px; background: transparent; color: #7d887d; font-size: 11px; }
.nav-icon { font-size: 20px; line-height: 1; }
.bottom-nav button.active { color: var(--fd-green); background: var(--fd-green-soft); font-weight: 750; }

@media (min-width: 720px) {
  .recipe-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .page, .welcome { max-width: 1100px; }
}

@media (min-width: 1024px) {
  .app-shell { padding-bottom: 28px; }
  .main { padding-left: calc(var(--fd-nav-width) + 38px); }
  .bottom-nav { top: 104px; right: auto; bottom: auto; left: max(18px, calc((100vw - var(--fd-content)) / 2)); width: var(--fd-nav-width); min-height: 0; display: flex; flex-direction: column; align-items: stretch; gap: 6px; padding: 12px; border: 1px solid var(--fd-border); border-radius: var(--fd-radius-lg); box-shadow: var(--fd-shadow); }
  .bottom-nav button { min-height: 58px; flex-direction: row; justify-content: flex-start; gap: 12px; padding: 8px 14px; font-size: 14px; }
  .nav-icon { width: 24px; font-size: 21px; text-align: center; }
  .welcome { margin-top: 30px; }
  .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 1500px) {
  .app-shell { --fd-content: 1440px; --fd-nav-width: 220px; }
  .main { padding-top: 76px; }
  .recipe-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

@media (max-width: 520px) {
  .topbar { min-height: 64px; }
  .account { max-width: 38vw; }
  .main { padding: 24px 16px 32px; }
  .welcome { margin: 18px auto; }
  .title { font-size: 34px; }
  .small-title { font-size: 30px; }
  .cards { gap: 10px; }
  .shortcut { min-height: 104px; padding: 16px; border-radius: var(--fd-radius-md); }
  .page-heading { align-items: center; }
  .recipe-grid { gap: 10px; }
  .recipe-card { min-height: 156px; flex-direction: column; }
  .recipe-art { width: 100%; height: 54px; flex-basis: 54px; }
  .recipe-info { padding: 11px; }
  .recipe-info .muted { min-height: 34px; }
  .add, .selected { width: 100%; min-height: 36px; }
  .mode-tabs button { padding-inline: 2px; font-size: 12px; }
  .bottom-nav { gap: 2px; padding-inline: 6px; }
  .bottom-nav button { flex: 1; min-width: 0; padding-inline: 2px; }
}

@media (min-width: 521px) and (max-width: 1023px) {
  .bottom-nav { gap: clamp(14px, 7vw, 56px); }
}
</style>






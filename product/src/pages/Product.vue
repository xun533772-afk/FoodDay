<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { canRefresh } from '../update-guard'
import MenuDrafts from '../components/MenuDrafts.vue'
import WorkspacePrompts from '../components/WorkspacePrompts.vue'
import { useFooddayStore } from '../stores'
import RecipeList from '../components/RecipeList.vue'
import { useRecipeStore } from '../recipe-store'
const book = useRecipeStore()
const store = useFooddayStore()
const buildId = typeof document !== 'undefined'
  ? document.querySelector<HTMLMetaElement>('meta[name="foodday-build"]')?.content
  : undefined
const supportsUpdates = Boolean(buildId && typeof navigator !== 'undefined' && navigator.serviceWorker)
const updateStatus = ref(supportsUpdates ? '应用启动时自动检查更新。' : '当前预览或浏览器不支持自动更新。')
function checkUpdate() {
  if (supportsUpdates) window.dispatchEvent(new Event('foodday:check'))
}
function showUpdate(event: Event) {
  updateStatus.value = (event as CustomEvent<string>).detail
}
function guardUpdate(event: Event) {
  const request = event as CustomEvent<{ ready: boolean }>
  if (!canRefresh(store, book) || book.warning || book.query || book.min || book.max ||
      document.querySelector('[data-foodday-editing="true"]')) {
    request.preventDefault()
    return
  }
  request.detail.ready = true
}
function networkChanged(event: { isConnected: boolean }) {
  void book.network(event.isConnected)
}
onMounted(() => {
  store.init()
  uni.onNetworkStatusChange?.(networkChanged)
})
onUnmounted(() => {
  book.shutdown()
  store.dispose()
  uni.offNetworkStatusChange?.(networkChanged)
})
defineExpose({ refreshPage: () => book.refresh() })
const nav = [
  { id: 'home', label: '首页', icon: '⌂' },
  { id: 'recipes', label: '菜谱', icon: '▦' },
  { id: 'shopping', label: '采购', icon: '✓' },
  { id: 'ledger', label: '账本', icon: '¥' },
  { id: 'mine', label: '我的', icon: '☺' },
] as const
function to(tab: string) {
  book.guard(() => {
    book.close(false)
    store.tab = tab
    void book.refresh()
  })
}
function leaving(event: BeforeUnloadEvent) {
  if (book.dirty) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeunload', leaving)
  window.addEventListener('foodday:update', showUpdate)
  window.addEventListener('foodday:idle', guardUpdate)
})
onUnmounted(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('beforeunload', leaving)
  window.removeEventListener('foodday:update', showUpdate)
  window.removeEventListener('foodday:idle', guardUpdate)
})
</script>
<template>
  <view class="app-shell" :class="{ 'is-home': store.tab === 'home' }">
    <view class="topbar">
      <view class="brand">
        <view class="pot" aria-hidden="true"><view /></view>
        FoodDay <text>V0.2.1</text>
      </view>
      <view class="account">{{ store.session?.user.email || '游客模式' }}</view>
    </view>
    <view class="main" :key="book.owner || 'guest'">
      <view v-if="store.loginRequired && store.tab !== 'mine'" class="notice" aria-live="polite">
        登录已失效，当前为游客模式。
        <button type="button" class="light-button" @click="to('mine')">重新登录</button>
      </view>
      <view v-if="book.status" class="notice" :class="{ synced: book.status.phase === 'synced', held: book.status.held }" aria-live="polite">
        <text>{{ book.syncText }}</text>
        <button
          type="button"
          class="light-button"
          v-if="book.status.held"
          @click="book.resolveConflict"
        >
          核对冲突
        </button>
        <button
          type="button"
          class="light-button"
          v-else
          :disabled="book.status.phase === 'syncing'"
          @click="book.refresh"
        >
          刷新与重试
        </button>
      </view>
      <view v-if="book.warning" class="invalid">{{ book.warning }}</view>
      <view v-if="store.tab === 'home'" class="home-page">
        <view class="home-hero">
          <view class="hero-scene">
            <!-- #ifdef H5 -->
            <svg class="kitchen-scene" viewBox="0 0 420 170" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
              <!-- Warm morning light and a window behind the counter. -->
              <path fill="#FAF1E3" d="M0 0h420v170H0z" />
              <path fill="#FFF9EF" d="M0 0h350L214 145H0z" />
              <path fill="#ECD6BB" d="M282 0h138v120h-138z" />
              <path fill="#FFF6E6" d="M304 0h116v108H304z" />
              <path fill="#D4E4B0" d="M330 0h90v89h-90z" />
              <circle cx="369" cy="16" r="27" fill="#F6EDC8" />
              <path fill="#BCCF83" d="M333 89V65q5-20 22-6 10-42 39-18 7-18 26-20v68z" />
              <g fill="#F5F5CD" opacity=".8"><circle cx="409" cy="44" r="8"/><circle cx="358" cy="67" r="7"/><circle cx="345" cy="23" r="5"/></g>
              <path fill="#D49B64" d="M325 0h9v80h86v10h-95zM334 31h86v7h-86z" />
              <path fill="#F3C995" d="M323 0h5v83h92v3h-97zM334 29h86v3h-86z" />
              <path fill="#C58954" d="M318 88h102v5H318z" />
              <path fill="#F1CFAB" d="M0 144L325 114l95 6v50H0z" />
              <path fill="#FFE4BE" d="M0 154l332-37 88 7v33L0 169z" />
              <path d="M12 166l193-22m112-9 100 4m-66 10 69 3" stroke="#D7A578" opacity=".55" fill="none" />
              <!-- Trailing leaves. -->
              <g transform="translate(12 0) scale(.97 .80)">
              <g fill="none" stroke="#627C39" stroke-width="1.5">
                <path d="M271 0q-26 17-13 48t-6 35M269 0q29 11 24 37t10 26M267 0q-1 29 11 45M280 0q35 1 37 27" />
              </g>
              <g fill="#638738">
                <path d="M258 11Q239-4 227 20q24 4 31-9M257 31q-21 1-22 21 19-3 22-21M260 51q17-4 15 15-14-2-15-15M254 71q-17-3-14 13 12 1 14-13M286 12q-6 19 10 24 7-19-10-24M299 10q2-13 23-6-6 12-23 6M302 59q-2 15 13 13 1-12-13-13" />
              </g>
              <g fill="#93A943">
                <path d="M269 3q-8-9-26 1 13 14 26-1M257 20q11-11 23 7-15 10-23-7M258 54q-21-7-24 11 20 5 24-11M255 75q12 6 5 19-12-9-5-19M275 38q21-1 11 18-13 1-11-18M292 40q2-19 19-14-4 17-19 14M317 20q-6-10-15-8 4 14 15 8" />
              </g>
              </g>
              <path d="M365 77q9-16 21-12m-11 0q-2-16 13-16" stroke="#537640" stroke-width="2" fill="none" />
              <path fill="#719240" d="M382 65q12-16 24 0-10 10-24 0M386 49q-5-12 13-10 6 14-13 10M372 64q-12-13-18 4 12 4 18-4M378 69q-11 13 1 21 10-9-1-21" />
              <!-- Wooden spoons and tomatoes. -->
              <ellipse cx="332" cy="126" rx="28" ry="5" fill="#C9905B" opacity=".4" />
              <g stroke="#BD7940" stroke-width="5" stroke-linecap="round">
                <path d="M326 99l-12-39m16 35 6-39m-1 45 13-32" />
              </g>
              <ellipse cx="312" cy="57" rx="9" ry="15" transform="rotate(-22 312 57)" fill="#C38849" />
              <ellipse cx="313" cy="56" rx="6" ry="11" transform="rotate(-22 313 56)" fill="#DBA368" />
              <ellipse cx="338" cy="55" rx="5" ry="13" transform="rotate(14 338 55)" fill="#DFA060" />
              <ellipse cx="350" cy="66" rx="5" ry="12" transform="rotate(28 350 66)" fill="#D79356" />
              <path d="M311 81q18 7 38 0l-3 38q-16 12-31 0z" fill="#FFFDF8" stroke="#E7C9A5" stroke-width="2" />
              <path d="M338 85l-1 38 8-4 3-36z" fill="#E7D1B6" />
              <ellipse cx="375" cy="132" rx="34" ry="5" fill="#CB8C54" opacity=".45" />
              <circle cx="370" cy="114" r="19" fill="#C64D2D" />
              <ellipse cx="367" cy="110" rx="16" ry="15" fill="#E87343" />
              <path fill="#47682E" d="M368 99l-13-4 8 7-4 4 11-3 8 4-4-6 10-4-12 1-3-9z" />
              <ellipse cx="359" cy="110" rx="3" ry="5" fill="#FFC59A" transform="rotate(32 359 110)" />
              <g transform="rotate(-25 392 126)"><ellipse cx="392" cy="126" rx="16" ry="10" fill="#DE673C"/><ellipse cx="392" cy="124" rx="14" ry="8" fill="#F3A270"/><path fill="#CB5230" d="M380 123q5-9 11-3l-2 4zm14-4q6-4 10 4l-9 1zm-9 9 7-3 6 3q-7 4-13 0"/></g>
              <!-- A woven basket with fresh vegetables. -->
              <g transform="translate(0 39) scale(.94 .75)">
              <ellipse cx="59" cy="157" rx="62" ry="8" fill="#B97746" opacity=".33" />
              <path fill="#548037" d="M43 137Q-8 130 0 105q3-18 25-6-10-30 11-27 8-25 30-5 27 4 0 51z" />
              <path fill="#8CAE45" d="M58 134Q-1 110 12 89q7-10 23 5-4-44 20-30 15 11 5 43 9-35 26-24 14 9-28 51z" />
              <path d="M53 136L43 74m8 48-34-24m38 31 23-39m-33 10-9-12m14 25 7-23" stroke="#D0DC81" fill="none" stroke-width="2.5" stroke-linecap="round" />
              <path d="M94 104l5-26m-4 18-6-12m15 23 18-22m-20 22 8-28" stroke="#729444" stroke-width="5" stroke-linecap="round" />
              <path d="M61 147q12-66 37-51 20 11-37 51" fill="#DB742E" />
              <path d="M76 144q29-58 46-37 10 17-46 37" fill="#F6A143" />
              <path stroke="#CB6B32" stroke-width="2" d="M78 109l10 5m-17 6 7 3m19-7 5 5m4-12 5 4" />
              <path fill="#9D6337" d="M14 136q0-38 31-23 13 8 5 24zm32-1q-3-36 27-26 19 9 8 26z" />
              <path stroke="#F6DEAE" stroke-width="3" d="M24 119l15 9m0-11-13 12m31-11 15 8m-1-12-12 14" />
              <path d="M6 128q52 15 118 0l-15 26q-49 13-86-1z" fill="#D29B65" stroke="#B67138" stroke-width="2" />
              <path d="M9 131q50 14 111 0m-105 9q47 12 100-1m-95 9q42 11 90 0" stroke="#F4C887" stroke-width="4" fill="none" stroke-linecap="round" />
              <path d="M28 135l7 19m10-16 3 19m14-18v19m15-20-3 20m19-21-5 18m18-21-6 19" fill="none" stroke="#B97844" stroke-width="2"/>
              </g>
              <!-- Gingham cloth and a ceramic casserole. -->
              <path fill="#FFF5D9" d="M139 160l37-43 159 18-34 32z" />
              <path stroke="#7E996A" stroke-width="8" opacity=".56" d="M155 160l35-41m-12 44 34-42m-9 42 31-39m-7 40 31-38m-7 40 30-37m-8 38 29-36m-8 36 28-33M148 151l161 13m-147-30 162 15m-151-28 160 17" />
              <path d="M133 155l39-39m-28 40 39-39m-30 40 39-40m-31 43 40-42" stroke="#F6E5CC" fill="none" stroke-linecap="round" stroke-width="2"/>
              <ellipse cx="253" cy="156" rx="65" ry="8" fill="#936331" opacity=".34" />
              <path d="M202 117q-27-8-24 6 3 10 28 7m99-14q28-8 23 6-3 10-26 7" fill="none" stroke="#926030" stroke-width="7" />
              <path d="M192 116q13 50 61 44 49 3 60-44z" fill="#FFF0D1" stroke="#D3A576" stroke-width="2" />
              <path fill="#E5B985" d="M280 125q-4 33-42 33 57 10 74-39z" />
              <ellipse cx="253" cy="116" rx="60" ry="18" fill="#AE5427" stroke="#FFDEAE" stroke-width="5" />
              <path d="M206 138q31 19 70 15-41 14-70-15" fill="#F6D7A8"/>
              <path d="M213 141l14 8" stroke="#FFFDF8" stroke-width="4" stroke-linecap="round"/>
              <g stroke="#9F4B24" stroke-width="1.5">
                <path fill="#C47130" d="M202 118l6-11 15-4 8 11-12 10-14-1zM251 124l1-14 16-3 8 12-11 11zM280 108l14-3 9 10-11 9-12-5z" />
                <path fill="#E69734" d="M219 123l8-13 10-3 9 12-12 10zM268 106l12-7 6 12-11 6z" />
                <path fill="#B54D21" d="M233 107l4-12 12-2 10 9-8 14-15-2zM269 125l5-13 11 2 7 11-10 4z" />
              </g>
              <g fill="#EBB04B">
                <circle cx="224" cy="106" r="4"/><circle cx="249" cy="119" r="3"/><circle cx="277" cy="120" r="4"/>
              </g>
              <g fill="#87AA46">
                <ellipse cx="227" cy="113" rx="5" ry="2"/><ellipse cx="271" cy="113" rx="3.5" ry="2"/>
                <ellipse cx="259" cy="123" rx="4" ry="2"/><ellipse cx="242" cy="110" rx="3.5" ry="2"/>
              </g>
              <path fill="#649030" d="M250 101q-20-5-16-14 15 1 16 14-1-14 14-17 6 12-14 17 10-6 20-2-10 12-20 2" />
              <path fill="none" stroke="#FFD18B" stroke-width="2" stroke-linecap="round" d="M209 111l7-3m23-9 8-2m10 18 4-1m28-2 5 2m-63 0 3 3" />
            </svg>
            <!-- #endif -->
            <view class="home-copy">
              <view class="pot" aria-hidden="true"><view /></view>
              <view>
                <text class="title">饭饭日记</text>
                <view class="eyebrow">今天也好好吃饭</view>
              </view>
            </view>
          </view>
          <view class="home-actions">
            <button type="button" class="primary hero-button" :aria-label="book.menu.length ? `开始点菜 · 已选 ${book.menu.length} 道` : '开始点菜'" @click="to('recipes')">
              <view class="glyph glyph-serve" aria-hidden="true"><view /></view>
              <text>开始点菜</text><view class="chevron" aria-hidden="true" />
            </button>
            <button type="button" class="shortcut" @click="to('recipes')" aria-label="浏览菜谱，搜索、筛选并查看详情">
              <view class="glyph glyph-recipes" aria-hidden="true" />
              <text class="strong">浏览菜谱</text><view class="chevron" aria-hidden="true" />
            </button>
          </view>
        </view>
        <button type="button" class="panel-card home-menu" @click="to('shopping')">
          <view class="section-line">
            <view class="glyph glyph-calendar" aria-hidden="true" />
            <text class="section-title">当前菜单</text>
            <text class="go-link">查看详情 ›</text>
          </view>
          <view v-if="!book.awaitingWorkspace" class="meal-strip">
            <view class="meal-info">
              <text class="meal-date">{{ book.current.mealDate }}</text>
              <text class="meal-name">{{ book.current.name }}</text>
            </view>
            <view class="meal-info">
              <view class="meal-label"><view class="glyph glyph-bowl" aria-hidden="true" />{{ book.current.people }} 人</view>
              <view v-if="book.dishes.length" class="meal-names">
                <text v-for="dish in book.dishes.slice(0, 4)" :key="dish.id" class="meal-dish">{{ dish.name }}</text>
              </view>
              <text v-else class="muted">还没有选菜</text>
            </view>
            <view class="meal-info menu-count">
              <text class="meal-label">已选</text><text>{{ book.menu.length }} 道菜</text>
            </view>
          </view>
          <text v-else class="muted">等待读取菜单</text>
        </button>
        <view class="home-picks">
          <view class="section-line">
            <view class="glyph glyph-leaves" aria-hidden="true" />
            <text class="section-title">精选菜谱</text>
            <button type="button" class="all-link" @click="to('recipes')">全部菜谱 ›</button>
          </view>
          <RecipeList>
            <template #featured="{ item, url }">
              <view class="featured-card">
                <button type="button" class="home-recipe" @click="to('recipes'); book.open(item.id)">
                  <image v-if="url" :src="url" class="recipe-cover" mode="aspectFit" />
                  <view v-else class="recipe-cover-fallback">封面待补充</view>
                  <text class="strong">{{ item.name }}</text>
                  <view class="featured-tags">
                    <text class="tag-pill">{{ item.tags[0] || item.category }}</text>
                    <text class="time-pill">{{ item.minutes }}分钟</text>
                  </view>
                </button>
                <button type="button" class="favorite-button" :aria-pressed="book.favoriteIds.includes(item.id)"
                  :aria-label="book.favoriteIds.includes(item.id) ? '取消收藏' : '收藏'" @click="book.favorite(item.id)">
                  {{ book.favoriteIds.includes(item.id) ? '♥' : '♡' }}
                </button>
              </view>
            </template>
          </RecipeList>
        </view>
        <button type="button" class="panel-card home-shopping" @click="to('shopping')">
          <view class="section-line">
            <view class="glyph glyph-shopping" aria-hidden="true"><view /></view>
            <text class="section-title">采购清单</text>
            <text class="go-link">去采购 ›</text>
          </view>
          <text v-if="book.awaitingWorkspace" class="muted">等待读取菜单</text>
          <MenuDrafts v-else />
        </button>
        <text class="intro home-caption">从 50 道家常菜里，挑一道今天想吃的。游客收藏、当前菜单和偏好保存在当前设备。</text>
        <view class="notice">
          {{
            store.pagesDemo
              ? 'FoodDay V0.2.1 · 游客体验版。账号登录和云端同步将在正式网页认证方案完成后开放。'
              : '游客数据保存在本机。登录后可同步收藏、私人菜谱、菜单与采购清单。'
          }}
        </view>
      </view>
      <RecipeList v-else-if="store.tab === 'recipes'" />
      <MenuDrafts v-else-if="store.tab === 'shopping'" />
      <view v-else-if="store.tab === 'ledger'" class="page ledger">
        <view class="screen-heading">
          <view class="title-lockup">
            <view class="glyph glyph-ledger" aria-hidden="true"><text>¥</text></view>
            <text class="title small-title">账本</text>
          </view>
          <view class="kitchen-art plate-art" aria-hidden="true">
            <view class="napkin" /><view class="rice-bowl"><view /></view>
          </view>
        </view>
        <view class="ledger-summary panel-card">
          <text class="strong">本月支出</text>
          <text class="ledger-start">从真实记录开始</text>
          <view class="pot" aria-hidden="true"><view /></view>
        </view>
        <view class="ledger-split">
          <view class="panel-card"><view class="pot" aria-hidden="true"><view /></view><view>做饭支出<text class="muted">暂无记录</text></view></view>
          <view class="panel-card"><view class="glyph glyph-bowl" aria-hidden="true" /><view>外卖支出<text class="muted">暂无记录</text></view></view>
        </view>
        <view class="panel-card recent">
          <view class="section-line"><view class="glyph glyph-list" aria-hidden="true" />最近记录</view>
          <view class="ledger-empty">当前没有采购或做饭流水。未知价格会标为待确认。</view>
        </view>
        <view class="notice">真实采购记账和做饭成本属于后续范围。</view>
      </view>
      <view v-else class="page mine">
        <view class="screen-heading">
          <view class="title-lockup">
            <view class="glyph glyph-mine" aria-hidden="true" />
            <text class="title small-title">我的账号</text>
          </view>
          <view class="kitchen-art" aria-hidden="true">
            <view class="herb" aria-hidden="true"><view /><view /><view /></view>
            <view class="utensils"><view /></view>
            <view class="tomato" />
          </view>
        </view>
        <view class="panel-card profile">
          <view class="portrait" aria-hidden="true"><view class="glyph glyph-mine" /></view>
          <view class="profile-info">
            <text class="strong">{{ store.session ? '账号与偏好' : store.pagesDemo ? '游客体验版' : '登录或注册' }}</text>
            <text v-if="store.session" class="status">已登录：{{ store.session.user.email }}</text>
            <text v-else-if="store.pagesDemo" class="status">FoodDay V0.2.1 · 游客体验版</text>
            <text v-if="book.status" class="profile-sync" :class="{ synced: book.status.phase === 'synced' }">{{ book.syncText }}</text>
            <text v-else-if="!store.session" class="profile-sync local-status">仅保存在本机</text>
          </view>
        </view>
        <view v-if="store.recoveryPending" class="panel-card">
          <text class="strong">设置新密码</text>
          <input
            v-model="store.recoveryPassword"
            password
            placeholder="至少 8 个字符"
            autocomplete="new-password"
          ><button
            type="button"
            class="primary"
            :disabled="store.busy"
            @click="store.updatePassword"
          >
            {{ store.operation === 'password' ? '正在更新…' : '更新密码' }}
          </button>
          <text class="status">{{ store.authMessage }}</text>
          <button type="button" class="light-button" :disabled="store.busy" @click="store.signOut">
            {{ store.operation === 'exit' || store.operation === 'updated' ? '正在退出…' : '退出并取消重置' }}
          </button>
        </view>
        <template v-else>
          <view class="panel-card preferences">
            <view class="section-line"><view class="glyph glyph-list" aria-hidden="true" />使用偏好</view>
            <view class="pref-row">
              <text>默认用餐人数</text>
              <input v-model="store.prefs.people" type="number" min="1" max="99" aria-label="默认用餐人数">
              <text v-if="store.preferenceErrors.people" class="field-error">{{ store.preferenceErrors.people }}</text>
            </view>
            <view class="pref-row">
              <text>食量系数</text>
              <picker
                :range="['小食量（0.8）', '正常（1.0）', '大食量（1.2）']"
                :value="store.prefs.appetite === 80 ? 0 : store.prefs.appetite === 120 ? 2 : 1"
                @change="
                  store.prefs.appetite = [80, 100, 120][
                    Number(($event as CustomEvent).detail.value)
                  ]
                "
                ><view class="picker-value">
                  {{
                    store.prefs.appetite === 80
                      ? '小食量'
                      : store.prefs.appetite === 120
                        ? '大食量'
                        : '正常'
                  }}
                </view></picker
              >
              <text v-if="store.preferenceErrors.appetite" class="field-error">{{ store.preferenceErrors.appetite }}</text>
            </view>
            <view class="pref-row">
              <text>人均外卖参考价（元）</text>
              <input v-model="store.prefs.price" placeholder="可不填，最多两位小数" aria-label="人均外卖参考价（元）">
              <text v-if="store.preferenceErrors.price" class="field-error">{{ store.preferenceErrors.price }}</text>
            </view>
            <view class="pref-row check-row">
              <text>自动加入库存（仅保存偏好）</text>
              <switch
                :checked="store.prefs.stock"
                @change="store.prefs.stock = Boolean(($event as CustomEvent).detail.value)"
              />
            </view>
            <button
              type="button"
              class="primary"
              :disabled="store.busy || store.readingSettings || store.settingsConflict"
              @click="store.saveSettings"
            >
              {{ store.operation === 'save' ? '正在保存…' : store.readingSettings ? '正在读取…' : '保存偏好' }}
            </button>
            <text class="status" aria-live="polite">{{ store.settingsMessage }}</text>
            <button
              v-if="store.session && store.settingsConflict"
              type="button"
              class="light-button"
              :disabled="store.busy || store.readingSettings"
              @click="store.loadSettings"
            >
              重新读取账户偏好
            </button>
          </view>
          <view class="panel-card account-extras">
            <view class="info-line"><view class="glyph glyph-list" aria-hidden="true" /><text>数据导出</text><text class="muted">暂未开放</text></view>
            <view class="info-line"><view class="glyph glyph-calendar" aria-hidden="true" /><text>备份提醒</text><text class="muted">暂未开放</text></view>
            <view class="info-line"><view class="glyph glyph-info" aria-hidden="true">?</view><text>帮助与关于</text><text class="muted">FoodDay V0.2.1</text></view>
            <view class="version-panel">
              <text class="strong">版本更新</text>
              <text class="muted">构建标识 · {{ buildId || '本地开发预览' }}</text>
              <text class="status">本次更新优化了登录、账号切换、菜单与采购体验，支持空闲时自动更新。</text>
              <button type="button" class="light-button check-update" :disabled="!supportsUpdates" @click="checkUpdate">
                检查更新
              </button>
              <text class="status" aria-live="polite">{{ updateStatus }}</text>
            </view>
          </view>
          <view v-if="store.session" class="profile-actions">
            <button
              type="button"
              v-if="store.session"
              class="light-button backup-entry"
              @click="book.inspectBackup"
            >
              查看最近的冲突副本
            </button><button
              type="button"
              v-if="store.session"
              :disabled="store.busy"
              class="light-button sign-out"
              @click="store.signOut"
            >
              {{ store.operation === 'exit' ? '正在退出…' : '退出登录' }}
            </button>
            <text v-if="store.session && store.authMessage" class="status" aria-live="polite">{{ store.authMessage }}</text>
          </view>
          <view v-if="store.pagesDemo" class="notice">
            当前版本支持游客体验及本地数据保存，账号登录和云端同步将在正式网页认证方案完成后开放。
          </view>
        </template>
        <view v-if="!store.session && !store.pagesDemo" class="panel-card">
          <view class="mode-tabs" :class="store.authMode">
            <button type="button" :disabled="store.busy" @click="store.setAuthMode('login')">登录</button>
            <button type="button" :disabled="store.busy" @click="store.setAuthMode('signup')">注册</button>
            <button type="button" :disabled="store.busy" @click="store.setAuthMode('recover')">忘记密码</button>
          </view>
          <input
            v-model="store.authEmail"
            :disabled="store.busy"
            type="text"
            placeholder="邮箱地址"
            autocomplete="email"
          ><input
            v-if="store.authMode !== 'recover'"
            v-model="store.authPassword"
            :disabled="store.busy"
            password
            placeholder="密码（至少 8 位）"
            autocomplete="current-password"
          ><button type="button" class="primary" :disabled="store.busy" @click="store.authenticate">
            {{
              store.operation === 'auth'
                ? (store.authMode === 'login' ? '正在登录…' : '提交中…')
                : store.authMode === 'login'
                  ? '邮箱登录'
                  : store.authMode === 'signup'
                    ? '创建账号'
                    : '发送重置邮件'
            }}
          </button>
          <text class="status" aria-live="polite">{{ store.authMessage }}</text>
        </view>
      </view>
    </view>
    <WorkspacePrompts />
    <view class="bottom-nav" aria-label="主导航">
      <button
        type="button"
        v-for="item in nav"
        :key="item.id"
        :class="store.tab === item.id ? 'active' : ''"
        :aria-current="store.tab === item.id ? 'page' : undefined"
        @click="to(item.id)"
      >
        <view class="nav-icon glyph" :class="`glyph-${item.id}`" aria-hidden="true">
          <text v-if="item.id === 'ledger'">{{ item.icon }}</text>
          <view v-else />
        </view>
        <text>{{ item.label }}</text>
      </button>
    </view>
  </view>
</template>

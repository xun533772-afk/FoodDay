<script setup lang="ts">
import { finalInput } from './final-input'
import { computed, nextTick, ref, watch, onUnmounted } from 'vue'
import { useRecipeStore } from '../recipe-store'
import { meals, applySettings, type Draft, type Settings } from '../domain/workspace'
import ShoppingList from './ShoppingList.vue'
import DraftDish from './DraftDish.vue'
import { useFooddayStore } from '../stores'
const app = useFooddayStore()
const book = useRecipeStore()
const creating = ref(false),
  error = ref('')
const appetites = [0.8, 1, 1.2] as const
const hasShopping = computed(
  () => book.menu.length > 0 || (book.current.shopping?.extras?.length ?? 0) > 0,
)
function fields(d: Draft) {
  return {
    name: d.name,
    mealDate: d.mealDate,
    mealType: d.mealType,
    people: String(d.people),
    appetiteFactor: d.appetiteFactor,
  }
}
const form = ref(fields(book.current)),
  editing = ref(false)
const managing = ref(false)
const selection = ref<string[]>([])
const shoppingEditing = ref(false)
const dishEditors = ref<string[]>([])
watch(()=>editing.value||managing.value||shoppingEditing.value||dishEditors.value.length>0,
  active=>{book.editingMenu=active},{flush:'sync'})
onUnmounted(()=>{book.editingMenu=false})
const allSelected = computed(
  () => book.menu.length > 0 && selection.value.length === book.menu.length,
)
function dishEditing(id: string, active: boolean) {
  dishEditors.value = dishEditors.value.filter((key) => key !== id)
  if (active) dishEditors.value.push(id)
}
function canManage() {
  if (!shoppingEditing.value && !dishEditors.value.length) return true
  book.notify('请先保存或取消正在编辑的用量或采购项目')
  return false
}
function finish() {
  managing.value = false
  selection.value = []
}
watch([() => book.owner, () => book.current.id], () => {
  finish()
  shoppingEditing.value = false
  dishEditors.value = []
})
function jump() {
  uni.pageScrollTo({ selector: '#dish-management', duration: 200 })
}
function manage(active: boolean) {
  if (!canManage()) return
  finish()
  managing.value = active
  void nextTick(jump)
}
function toggle(id: string) {
  selection.value = selection.value.includes(id)
    ? selection.value.filter((key) => key !== id)
    : [...selection.value, id]
}
function toggleAll() {
  selection.value = allSelected.value ? [] : book.menu.map((item) => item.recipeId)
}
function requestRemoval(ids: string[]) {
  if (!ids.length || !canManage()) return
  book.confirmRemove(ids, () => {
    finish()
    if (book.menu.length) void nextTick(jump)
    else book.scroll()
  })
}
function requestDelete() {
  if (canManage()) book.deleteDraft()
}
let initial = ''
watch(
  form,
  () => {
    book.dirty = editing.value && initial !== JSON.stringify(form.value)
    error.value = ''
  },
  { deep: true, flush: 'sync' },
)
function start(add = false) {
  if (!canManage()) return
  finish()
  creating.value = add
  editing.value = true
  const data = fields(add ? book.blankDraft() : book.current)
  initial = JSON.stringify(data)
  form.value = data
  book.scroll()
}
function cancel() {
  editing.value = false
  book.dirty = false
  error.value = ''
}
function save() {
  if (!editing.value || book.dialog || book.awaitingWorkspace) return
  try {
    const settings: Settings = { ...form.value, people: Number(form.value.people) }
    const draft = creating.value ? book.blankDraft() : book.current
    const changes: Partial<Settings> = { ...settings }
    if (draft.people === settings.people) delete changes.people
    if (draft.appetiteFactor === settings.appetiteFactor) delete changes.appetiteFactor
    applySettings(draft, changes, 'keep')
    book.adjusted(draft, changes, (d) => {
      if (creating.value ? book.createDraft(d) : book.saveDraft(d)) {
        cancel()
        book.scroll()
      }
    })
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>
<template>
  <view v-if="app.tab === 'home'" class="preview-body">
    <ShoppingList v-if="hasShopping">
      <template #preview="{ rows, error, formatAmount }">
        <text v-if="error" class="invalid">{{ error }}</text>
        <template v-else-if="rows.length">
          <text class="preview-count">共 {{ rows.length }} 项</text>
          <view class="preview-items">
            <view v-for="row in rows.slice(0, 4)" :key="row.key" class="preview-row" :class="{ checked: row.checked }">
              <text class="check-mark" aria-hidden="true">{{ row.checked ? '✓' : '' }}</text>
              <view class="food-symbol" :data-food="row.ingredientId" aria-hidden="true" />
              <text class="preview-name">{{ row.name }}</text>
              <text class="preview-amount">{{ formatAmount(row.planned ?? row.suggested, row.unit) }}</text>
            </view>
          </view>
        </template>
        <text v-else class="muted">当前没有采购项目。</text>
      </template>
    </ShoppingList>
    <text v-else class="muted">选好菜后，这里会列出要买的食材。</text>
  </view>
  <view v-else-if="book.awaitingWorkspace" class="page empty">
    首次读取完成后，就可以查看和编辑菜单与采购清单。
  </view>
  <view v-else class="page studio drafts-page">
    <view class="screen-heading">
      <view class="title-lockup">
        <view class="glyph glyph-shopping" aria-hidden="true"><view /></view>
        <text class="title small-title">{{ editing ? (creating ? '新建菜单' : '编辑菜单') : '采购清单' }}</text>
      </view>
      <view class="kitchen-art basket-art" aria-hidden="true">
        <view class="herb" aria-hidden="true"><view /><view /><view /></view>
        <view class="carrot" /><view class="carrot second" /><view class="tomato" />
        <view class="basket" />
      </view>
    </view>
    <view class="e-row draft-toolbar">
      <view class="eyebrow draft-info">采购准备 · {{ book.status ? '账号菜单' : '仅保存在本机' }}</view>
      <button v-if="!editing" type="button" class="light-button new-draft" @click="start(true)">
        ＋ 新建菜单
      </button>
    </view>
    <view v-if="editing" class="panel-card draft-form e-fields">
      <view>
        菜单名称<input
          v-model="form.name"
          @blur="form.name = finalInput($event, form.name)"
          class="draft-name"
          placeholder="如 周末家宴"
          maxlength="80"
        >
      </view>
      <view class="e-pair">
        <view>
          用餐日期<picker
            mode="date"
            :value="form.mealDate"
            @change="form.mealDate = ($event as CustomEvent).detail.value"
            ><view class="e-picker">{{ form.mealDate }} ▾</view></picker
          >
        </view>
        <view>
          人数<input
            type="number"
            class="draft-people"
            v-model="form.people"
            @blur="form.people = finalInput($event, form.people)"
            placeholder="1–99"
          >
        </view>
      </view>
      <view>
        餐别
        <view class="e-options">
          <button
            type="button"
            v-for="(label, k) in meals"
            :key="k"
            :class="{ chosen: form.mealType === k }"
            @click="form.mealType = k"
          >
            {{ label }}
          </button>
        </view>
      </view>
      <view>
        食量
        <view class="e-options">
          <button
            type="button"
            v-for="(a, i) in appetites"
            :key="a"
            :class="{ chosen: form.appetiteFactor === a }"
            @click="form.appetiteFactor = a"
          >
            {{ ['偏小', '正常', '偏大'][i] }} × {{ a }}
          </button>
        </view>
      </view>
      <view v-if="error" class="invalid">{{ error }}</view>
      <view class="e-actions">
        <button type="button" class="light-button" @click="book.guard(cancel)">取消</button
        ><button type="button" class="primary save-draft" :disabled="!!book.dialog" @click="save">保存菜单</button>
      </view>
    </view>
    <view v-else class="draft-layout">
      <view class="draft-list">
        <button
          v-for="d in book.space.drafts"
          :key="d.id"
          type="button"
          class="draft-tile"
          :class="{ current: d.id === book.current.id }"
          @click="canManage() && book.selectDraft(d.id)"
        >
          <text class="muted">
            {{ d.id === book.current.id ? '● 当前菜单' : '切换菜单' }} · {{ d.items.length }} 道
          </text>
          <text class="strong">{{ d.name }}</text>
          <text class="muted">{{ d.mealDate }} · {{ meals[d.mealType] }} · {{ d.people }} 人 · 食量 × {{ d.appetiteFactor }}</text>
        </button>
      </view>
      <view class="panel-card current-draft" :key="book.current.id">
        <view class="draft-heading">
          <text class="section-title">{{ book.current.name }}</text>
          <view class="control-hint">
            {{ book.current.mealDate }} · {{ meals[book.current.mealType] }} ·
            {{ book.menu.length }} 道菜 · {{ book.current.people }} 人 · 食量 ×
            {{ book.current.appetiteFactor }}
          </view>
          <view v-if="!managing" class="e-options menu-tools">
            <button type="button" class="edit-draft" @click="start()">编辑菜单</button>
            <button v-if="book.menu.length" type="button" class="manage-link" @click="jump">
              管理菜品（{{ book.menu.length }} 道）↓
            </button>
          </view>
        </view>
        <view v-show="!managing">
          <ShoppingList v-if="hasShopping" @editing="shoppingEditing = $event" />
        </view>
        <view id="dish-management" class="e-row dish-heading">
          <text class="section-title">菜单菜品 · {{ book.menu.length }} 道</text>
          <button
            v-if="book.menu.length"
            type="button"
            class="light-button batch-start"
            @click="manage(!managing)"
          >
            {{ managing ? '完成' : '批量管理' }}
          </button>
        </view>
        <view v-if="managing" class="batch-panel">
          <view class="e-row">
            <text aria-live="polite">已选 {{ selection.length }} / {{ book.menu.length }} 道</text>
            <button type="button" class="light-button" @click="toggleAll">
              {{ allSelected ? '取消全选' : '全选' }}
            </button>
          </view>
          <button
            v-for="item in book.menu"
            :key="item.recipeId"
            type="button"
            class="batch-item"
            :class="{ selected: selection.includes(item.recipeId) }"
            :aria-pressed="selection.includes(item.recipeId)"
            @click="toggle(item.recipeId)"
          >
            <text class="batch-box">{{ selection.includes(item.recipeId) ? '✓' : '' }}</text>
            <text class="batch-name">{{ item.snapshot.name }}</text>
            <text class="muted">
              {{
                item.portionFactor === 1 ? '标准' : item.portionFactor === 1.25 ? '大份' : '小份'
              }}
            </text>
          </button>
          <view class="e-options batch-actions">
            <button type="button" :disabled="!selection.length" @click="selection = []">
              取消选择
            </button>
            <button
              type="button"
              class="danger batch-remove"
              :disabled="!selection.length"
              @click="requestRemoval(selection)"
            >
              移除选中（{{ selection.length }}）
            </button>
          </view>
        </view>
        <view v-else>
          <DraftDish
            v-for="item in book.menu"
            :key="item.recipeId"
            :dish="item"
            @editing="dishEditing(item.recipeId, $event)"
            @remove="requestRemoval([item.recipeId])"
          />
        </view>
        <view v-if="!book.menu.length" class="empty">
          {{ hasShopping ? '当前只有额外购买项。选菜后会一起列出食材。' : '这份菜单还没有菜。选好菜后，这里会自动列出要买的食材。' }}
        </view>
        <button
          v-if="!managing"
          type="button"
          class="primary pick-more"
          @click="
            book.close(false);
            app.tab = 'recipes';
          "
        >
          {{ book.menu.length ? '继续选菜' : '去菜谱选菜' }}
        </button>
        <view v-if="!managing" class="delete-zone">
          <button type="button" class="delete-draft" @click="requestDelete">删除整份菜单</button>
        </view>
      </view>
    </view>
  </view>
</template>

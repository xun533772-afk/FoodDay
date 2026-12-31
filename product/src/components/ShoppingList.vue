<script setup lang="ts">
import { finalInput } from './final-input'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRecipeStore } from '../recipe-store'
import { exactUnits } from '../domain/ingredients'
import {
  displayAmount as fmt,
  extraItem,
  shoppingInputSignature,
  shoppingRows,
  updateLine,
  type ShoppingRow,
} from '../domain/shopping'
const book = useRecipeStore()
let mounted = true
onUnmounted(() => { mounted = false })
const emit = defineEmits<{ editing: [active: boolean] }>()
const hidden = ref(false),
  expanded = ref(''),
  add = ref(false),
  edit = ref(''),
  error = ref('')
const name = ref(''),
  amount = ref(''),
  unit = ref(exactUnits[0]),
  refresh = ref(0)
type ListResult = { draft: string; rows: ShoppingRow[]; generation: number; error?: string }
const result = computed<ListResult>((previous) => {
  const draft = book.current.id
  try {
    return {
      draft,
      rows: shoppingRows(book.current),
      generation: refresh.value,
    }
  } catch {
    const rows = previous?.draft === draft ? previous.rows : []
    return {
      draft, rows, generation: refresh.value,
      error: `清单计算失败，请检查菜品用量后重试。${rows.length ? '以下为上次清单，仅供查看。' : ''}`,
    }
  }
})
const checked = computed(() => result.value.rows.filter((row) => row.checked).length)
const groups = computed(() => {
  const map = new Map<string, ShoppingRow[]>()
  for (const row of result.value.rows) {
    if (!result.value.error && hidden.value && row.checked) continue
    const group = map.get(row.group) ?? []
    group.push(row)
    map.set(row.group, group)
  }
  return [...map].map(([label, rows]) => ({ label, rows }))
})
function reset() {
  edit.value = ''
  add.value = false
  error.value = ''
  name.value = ''
  amount.value = ''
}
watch(
  () => book.current.items,
  () => {
    reset()
    expanded.value = ''
  },
)
let lastCheck: { key: string; time: number } | undefined
function toggle(row: ShoppingRow) {
  if (result.value.error || !result.value.rows.includes(row)) return
  const time = Date.now()
  if (lastCheck?.key === row.key && time >= lastCheck.time && time - lastCheck.time < 350) return
  if (
    book.saveDraft(
      updateLine(book.current, row, { checked: !row.checked }),
      row.checked ? '已取消勾选' : '已勾选，仅作清单核对',
    )
  ) {
    lastCheck = { key: row.key, time }
    reset()
  }
}
function start(row?: ShoppingRow) {
  reset()
  if (row) {
    edit.value = row.key
    amount.value = String(row.planned ?? row.suggested ?? '')
  } else add.value = true
}
function plan(row: ShoppingRow, restore = false) {
  if (result.value.error || (!restore && edit.value !== row.key)) return
  try {
    if (!restore && !String(amount.value).trim()) throw Error('请填写计划数量')
    const draft = updateLine(book.current, row, { planned: restore ? null : Number(amount.value) })
    if (book.saveDraft(draft, '采购计划已更新，请重新核对该项')) reset()
  } catch (e) {
    error.value = (e as Error).message
  }
}
function extras(remove?: string) {
  if (result.value.error || (!remove && !add.value)) return
  try {
    const d = book.current,
      state = d.shopping ?? { marks: [], extras: [] }
    const items = remove
      ? state.extras.filter((i) => i.id !== remove)
      : [...state.extras, extraItem(name.value, Number(amount.value), unit.value)]
    if (
      book.saveDraft(
        { ...d, shopping: { ...state, extras: items } },
        remove ? '已移除额外项目' : '已加入额外购买',
      )
    )
      reset()
  } catch (e) {
    error.value = (e as Error).message
  }
}
function copy(uncheckedOnly = false) {
  const lines = groups.value.flatMap((g) =>
    g.rows
      .filter((r) => !uncheckedOnly || !r.checked)
      .map((r) => `${r.checked ? '☑' : '□'} ${r.name} ${fmt(r.planned ?? r.suggested, r.unit)}`),
  )
  uni.setClipboardData({
    data: [book.current.name, ...lines].join('\n'),
    success: () => mounted && book.notify(uncheckedOnly ? '已复制未勾选项目' : '已复制全部可见项目'),
    fail: () => mounted && book.notify('复制失败，请检查剪贴板权限'),
  })
}
function clearAll() {
  book.ask(
    '清空当前采购项目？',
    '将移除自动生成的采购需求、勾选、手动采购计划和额外购买项目。此操作只影响当前菜单。',
    [
      {
        label: '确认清空',
        run: () => {
          book.saveDraft(
            {
              ...book.current,
              shopping: {
                marks: [],
                extras: [],
                clearedSignature: shoppingInputSignature(book.current),
              },
            },
            '当前采购项目已清空',
          )
          reset()
        },
      },
    ],
  )
}
function reload() {
  refresh.value++
  book.notify(result.value.error ?? (result.value.rows.length ? '已按当前菜单刷新，未变项目保留勾选' : '当前没有采购项目'))
}
watch(
  () => add.value || !!edit.value,
  (active) => emit('editing', active),
)
</script>
<template>
  <slot v-if="$slots.preview" name="preview" :format-amount="fmt" :rows="result.rows" :error="result.error" />
  <view v-else class="shopping-list">
    <view class="shop-summary">
      <view class="summary-count">
        <view class="glyph glyph-list" aria-hidden="true" />
        <text>共 {{ result.rows.length }} 项</text>
      </view>
      <view class="summary-done">
        <view class="summary-label"><view class="glyph glyph-shopping" aria-hidden="true"><view /></view>已核对</view>
        <text class="strong">{{ checked }} / {{ result.rows.length }} 项</text>
      </view>
      <view class="progress-track">
        <view :style="{ width: `${(checked / (result.rows.length || 1)) * 100}%` }" />
      </view>
    </view>
    <view class="e-options shop-tools">
      <button type="button" class="regenerate" @click="reload">{{ result.error ? '重试计算' : '刷新清单' }}</button>
      <template v-if="!result.error">
        <button
          type="button"
          class="hide-checked"
          :class="{ chosen: hidden }"
          @click="hidden = !hidden"
        >
          {{ hidden ? '显示全部' : '隐藏已勾选' }}
        </button>
        <button type="button" class="extra-start" @click="start()">＋ 额外购买</button>
      </template>
    </view>
    <view v-if="add && !result.error" class="shop-detail">
      <input
        v-model="name"
        @blur="name = finalInput($event, name)"
        class="extra-name"
        placeholder="额外购买的物品"
        maxlength="60"
      >
      <view class="e-pair">
        <input
          v-model="amount"
          @blur="amount = finalInput($event, amount)"
          class="extra-amount"
          type="digit"
          placeholder="计划数量"
        ><picker
          :range="exactUnits"
          @change="unit = exactUnits[Number(($event as CustomEvent).detail.value)]"
          ><view class="e-picker">{{ unit }} ▾</view></picker
        >
      </view>
      <view v-if="error" class="invalid">{{ error }}</view>
      <view class="e-options">
        <button type="button" @click="reset">取消</button
        ><button type="button" class="chosen extra-save" @click="extras()">加到清单</button>
      </view>
    </view>
    <view v-if="result.error" class="invalid" aria-live="assertive">{{ result.error }}</view>
    <view v-else-if="!result.rows.length" class="control-hint">
      当前没有采购项目。调整菜品或用量后会重新计算，也可以添加额外购买项。
    </view>
    <view v-else-if="!groups.length" class="control-hint">已全部核对，点「显示全部」查看。</view>
    <view v-if="groups.length" class="group-counts">
      <text v-for="group in groups" :key="group.label">{{ group.label }}（{{ group.rows.length }}）</text>
    </view>
    <view class="shop-groups">
      <view v-for="group in groups" :key="group.label" class="shop-group">
        <view class="shop-label">{{ group.label }} · {{ group.rows.length }}</view>
        <view
          class="shop-item"
          v-for="row in group.rows"
          :key="row.key"
          :class="{ checked: row.checked }"
        >
          <view class="shop-line">
            <button
              type="button"
              class="shop-check"
              :aria-pressed="row.checked"
              :disabled="!!result.error"
              :aria-label="(row.checked ? '取消勾选' : '勾选') + row.name"
              @click="toggle(row)"
            >
              <text class="check-mark">{{ row.checked ? '✓' : '' }}</text>
            </button>
            <button
              type="button"
              class="shop-open"
              @click="
                expanded = expanded === row.key ? '' : row.key;
                reset();
              "
            >
              <view class="e-row shop-values">
                <view class="shop-ingredient">
                  <view class="food-symbol" :data-food="row.ingredientId" aria-hidden="true" />
                  <text class="shop-name">{{ row.name }}</text>
                </view>
                <text class="shop-qty">
                  <text class="quantity-label">{{ row.planned === null ? '建议' : '计划' }}</text>
                  {{ fmt(row.planned ?? row.suggested, row.unit) }}
                </text>
              </view>
              <text class="muted">
                {{
                  row.extra
                    ? '额外购买'
                    : `需求 ${fmt(row.quantity, row.unit)} · ${row.sources.length} 道菜`
                }} · {{ expanded === row.key ? '收起 ▴' : '详情 ▾' }}
              </text>
              <view v-if="row.note" class="shop-note">{{ row.note }}</view>
            </button>
          </view>
          <view v-if="expanded === row.key" class="shop-detail">
            <template v-if="!row.extra">
              <view v-for="s in row.sources" :key="s.recipeId" class="source-line">
                <text class="strong">{{ s.name }}</text>
                <view>
                  {{ s.servings }} 人标准 {{ fmt(s.standard, s.standardUnit) }} ·
                  {{ s.manual ? '手动' : '烹饪' }} {{ fmt(s.cooking, s.unit) }}
                </view>
              </view>
              <view>总需求 {{ fmt(row.quantity, row.unit) }}</view>
              <view>
                {{ row.reason }}{{
                  row.available === null ? '' : ` ${fmt(row.available, row.unit)}`
                }}{{ row.deducted === null ? '' : ` · 抵扣 ${fmt(row.deducted, row.unit)}` }}
              </view>
              <view>
                未抵扣缺口
                {{ row.gap === null ? '待核对' : fmt(row.gap, row.unit) }} · 建议
                {{ fmt(row.suggested, row.unit) }}
              </view>
            </template>
            <view v-if="!result.error && edit === row.key">
              计划采购（{{ row.unit }}）<input
                type="digit"
                class="plan-amount"
                v-model="amount"
                @blur="amount = finalInput($event, amount)"
                placeholder="仅修改采购计划"
              >
              <view v-if="error" class="invalid">{{ error }}</view>
              <view class="e-options">
                <button type="button" @click="reset">取消</button
                ><button type="button" class="chosen plan-save" @click="plan(row)">保存计划</button>
              </view>
            </view>
            <view v-else-if="!result.error" class="e-options">
              <button
                v-if="exactUnits.includes(row.unit)"
                type="button"
                class="plan-start"
                @click="start(row)"
              >
                修改计划
              </button>
              <button v-if="row.planned !== null" type="button" @click="plan(row, true)">
                恢复建议
              </button>
              <button v-if="row.extra" type="button" class="danger" @click="extras(row.key)">
                移除项目
              </button>
              <text v-if="!exactUnits.includes(row.unit)">请在菜品中补充明确用量和单位。</text>
            </view>
          </view>
        </view>
      </view>
    </view>
    <view v-if="!result.error" class="e-options shop-tools secondary-tools">
      <button type="button" :disabled="!groups.length" class="copy-all" @click="copy(false)">
        复制全部项目
      </button>
      <button type="button" :disabled="!groups.length" class="copy-unchecked" @click="copy(true)">
        仅复制未勾选
      </button>
      <button type="button" :disabled="!groups.length" class="clear-all" @click="clearAll">
        清空全部项目
      </button>
    </view>
    <view class="control-hint shop-policy">
      尚未接入库存 · 按总需求建议采购。勾选仅供核对，不记账、不入库。来源或用量变化会重置对应勾选和计划。
    </view>
  </view>
</template>

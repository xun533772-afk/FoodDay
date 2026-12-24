<script setup lang="ts">
import { finalInput } from './final-input'
import { computed, ref, watch } from 'vue'
import { useRecipeStore } from '../recipe-store'
import { exactUnits } from '../domain/ingredients'
import {
  displayAmount as fmt,
  extraItem,
  shoppingInputSignature,
  shoppingRows,
  updateLine,
  type ShoppingRow,
  type Stock,
} from '../domain/shopping'
const book = useRecipeStore()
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
const simulate = ref(false)
const stock: Stock | undefined =
  import.meta.env.VITE_FOODDAY_FIXTURE === '1'
    ? {
        egg: { quantity: 1, unit: '个' },
        tomato: { quantity: 0.5, unit: 'kg' },
        scallion: { quantity: 10, unit: 'g' },
        salt: { quantity: 1, unit: '瓶' },
      }
    : undefined
const result = computed(() => {
  try {
    return {
      rows: shoppingRows(book.current, simulate.value && book.fixture ? stock : undefined),
      generation: refresh.value,
    }
  } catch {
    return { rows: [], generation: refresh.value, error: '清单计算失败，请检查菜单快照和用量。' }
  }
})
const checked = computed(() => result.value.rows.filter((row) => row.checked).length)
const groups = computed(() => {
  const map = new Map<string, ShoppingRow[]>()
  for (const row of result.value.rows) {
    if (hidden.value && row.checked) continue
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
function toggle(row: ShoppingRow) {
  if (
    book.saveDraft(
      updateLine(book.current, row, { checked: !row.checked }),
      row.checked ? '已取消勾选' : '已勾选，仅作清单核对',
    )
  )
    reset()
}
function start(row?: ShoppingRow) {
  reset()
  if (row) {
    edit.value = row.key
    amount.value = String(row.planned ?? row.suggested ?? '')
  } else add.value = true
}
function plan(row: ShoppingRow, restore = false) {
  try {
    if (!restore && !String(amount.value).trim()) throw Error('请填写计划数量')
    const draft = updateLine(book.current, row, { planned: restore ? null : Number(amount.value) })
    if (book.saveDraft(draft, '采购计划已更新，请重新核对该项')) reset()
  } catch (e) {
    error.value = (e as Error).message
  }
}
function extras(remove?: string) {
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
    success: () => book.notify(uncheckedOnly ? '已复制未勾选项目' : '已复制全部可见项目'),
    fail: () => book.notify('复制失败，请检查剪贴板权限'),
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
              shopping: { marks: [], extras: [], clearedSignature: shoppingInputSignature(book.current) },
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
  reset()
  refresh.value++
  book.notify(result.value.error ?? '已按当前菜单重新生成，未变项目保留勾选')
}
watch(() => add.value || !!edit.value, (active) => emit('editing', active))
</script>
<template>
  <view class="shopping-list">
    <view class="shop-summary">
      <view class="e-row">
        <text class="strong">已核对 {{ checked }} / {{ result.rows.length }} 项</text>
      </view>
      <view class="progress-track">
        <view :style="{ width: `${(checked / (result.rows.length || 1)) * 100}%` }" />
      </view>
      <view class="control-hint">
        {{
          simulate ? '测试库存抵扣中 · 仅预览' : '尚未接入库存 · 按总需求建议采购'
        }}。勾选仅供核对，不记账、不入库。来源或用量变化会重置对应勾选和计划。
      </view>
    </view>
    <view class="e-options shop-tools">
      <button
        v-if="book.fixture"
        type="button"
        class="stock-switch"
        :class="{ chosen: simulate }"
        @click="
          simulate = !simulate;
          hidden = false;
          reset();
        "
      >
        {{ simulate ? '关闭' : '开启' }}测试库存抵扣
      </button>
      <button type="button" class="regenerate" @click="reload">刷新清单</button>
      <template v-if="!simulate && !result.error">
        <button
          type="button"
          class="hide-checked"
          :class="{ chosen: hidden }"
          @click="hidden = !hidden"
        >
          {{ hidden ? '显示全部' : '隐藏已勾选' }}
        </button>
        <button type="button" :disabled="!groups.length" class="copy-all" @click="copy(false)">
          复制全部项目
        </button><button
          type="button"
          :disabled="!groups.length"
          class="copy-unchecked"
          @click="copy(true)"
        >
          仅复制未勾选
        </button><button
          type="button"
          :disabled="!groups.length"
          class="clear-all"
          @click="clearAll"
        >
          清空全部项目
        </button>
        <button type="button" class="extra-start" @click="start()">＋ 额外购买</button>
      </template>
    </view>
    <view v-if="add" class="shop-detail">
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
    <view v-if="result.error" class="invalid">{{ result.error }}</view>
    <view v-else-if="!result.rows.length" class="control-hint">清单已清空。调整菜品或用量后将重新计算。</view>
    <view v-else-if="!groups.length" class="control-hint">已全部核对，点「显示全部」查看。</view>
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
              :disabled="simulate"
              :aria-label="(row.checked ? '取消勾选' : '勾选') + row.name"
              @click="toggle(row)"
            >
              <text>{{ row.checked ? '✓' : '' }}</text>
            </button>
            <button
              type="button"
              class="shop-open"
              @click="
                expanded = expanded === row.key ? '' : row.key;
                reset();
              "
            >
              <view class="e-row">
                <text class="shop-name">{{ row.name }}</text>
                <text class="shop-qty">
                  {{ simulate || row.planned === null ? '建议' : '计划' }}
                  {{ fmt(simulate ? row.suggested : (row.planned ?? row.suggested), row.unit) }}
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
              <view v-if="simulate && !row.extra" class="shop-note">
                {{
                  row.deducted === null
                    ? row.reason
                    : `抵扣 ${fmt(row.deducted, row.unit)} · 缺口 ${fmt(row.gap, row.unit)}`
                }}
              </view>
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
                {{ simulate ? '采购缺口' : '未抵扣缺口' }}
                {{ row.gap === null ? '待核对' : fmt(row.gap, row.unit) }} · 建议
                {{ fmt(row.suggested, row.unit) }}
              </view>
            </template>
            <view v-if="edit === row.key">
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
            <view v-else-if="!simulate" class="e-options">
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
  </view>
</template>

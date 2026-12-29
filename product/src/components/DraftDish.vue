<script setup lang="ts">
import { finalInput } from './final-input'
import { ref, computed, watch } from 'vue'
import { useRecipeStore } from '../recipe-store'
import { scaleRecipe, exactUnits, type PortionFactor } from '../domain/ingredients'
import { setOverride, setPortion, type Dish } from '../domain/workspace'
import RecipeIngredientList from './RecipeIngredientList.vue'
import { useFooddayStore } from '../stores'
const app = useFooddayStore()
const props = defineProps<{ dish: Dish }>()
const emit = defineEmits<{ remove: []; editing: [active: boolean] }>()
const book = useRecipeStore()
const expanded = ref(false),
  key = ref(''),
  amount = ref(''),
  unit = ref(exactUnits[0]),
  error = ref('')
watch(key, (value) => emit('editing', !!value))
function toggleAmounts() {
  if (key.value) return book.notify('请先保存或取消正在编辑的用量')
  expanded.value = !expanded.value
}
const rows = computed(() =>
  scaleRecipe(
    props.dish.snapshot,
    props.dish.legacyPeople ?? book.current.people,
    props.dish.legacyAppetite ?? book.current.appetiteFactor,
    props.dish.portionFactor,
    new Map(Object.entries(props.dish.overrides)),
  ),
)
const portions = [0.75, 1, 1.25] as const
function portion(value: PortionFactor) {
  book.saveDraft(setPortion(book.current, props.dish.recipeId, value))
}
function edit(i: number) {
  const row = rows.value[i]
  key.value = row.ingredient.ingredientId
  amount.value = String(row.quantity ?? '')
  unit.value = exactUnits.includes(row.unit) ? row.unit : 'g'
  error.value = ''
}
function apply(reset = false) {
  const quantity = Number(amount.value)
  if (!reset && (!String(amount.value).trim() || !Number.isFinite(quantity) || quantity < 0)) {
    error.value = '请填写非负数，或恢复自动计算'
    return
  }
  if (
    book.saveDraft(
      setOverride(
        book.current,
        props.dish.recipeId,
        key.value,
        reset ? null : { quantity, unit: unit.value },
      ),
    )
  )
    key.value = ''
}
</script>
<template>
  <view class="draft-dish">
    <view class="menu-row">
      <button
        type="button"
        class="menu-row-name"
        @click="
          book.open(dish.recipeId, true);
          app.tab = 'recipes';
        "
      >
        {{ dish.snapshot.name }}
      </button><button type="button" class="remove" @click="emit('remove')">移除这道菜</button>
    </view>
    <view
      v-if="book.sourceFor(dish.recipeId)?.seedVersion !== dish.snapshot.seedVersion"
      class="control-hint"
    >
      原菜谱已修改或删除，仍使用加入时的版本。
    </view>
    <view v-if="dish.legacyPeople || dish.legacyAppetite" class="control-hint">
      沿用旧菜单 {{ dish.legacyPeople ?? book.current.people }} 人 · 食量 ×
      {{ dish.legacyAppetite ?? book.current.appetiteFactor }}
    </view>
    <view class="e-row">
      <view class="e-options">
        <button
          type="button"
          v-for="(factor, i) in portions"
          :key="factor"
          :class="{ chosen: dish.portionFactor === factor }"
          @click="portion(factor)"
        >
          {{ ['小份', '标准', '大份'][i] }}
        </button>
      </view>
      <button type="button" class="back-button adjust" @click="toggleAmounts">
        {{ expanded ? '收起用量' : '调整用量' }}{{
          Object.keys(dish.overrides).length ? ' · 手动' : ''
        }}
      </button>
    </view>
    <view v-if="expanded" class="override-list">
      <RecipeIngredientList :items="rows" />
      <view class="control-hint">点食材修改实际用量。建议采购仅计算本菜，未抵扣库存。</view>
      <view class="e-options">
        <button
          type="button"
          v-for="(r, i) in rows"
          :key="r.ingredient.ingredientId"
          :class="{ chosen: key === r.ingredient.ingredientId }"
          @click="edit(i)"
        >
          {{ r.ingredient.name }}{{ dish.overrides[r.ingredient.ingredientId] ? ' · 手动' : '' }}
        </button>
      </view>
      <view v-if="key" class="override-edit">
        <view class="e-pair">
          <input
            type="digit"
            class="override-amount"
            v-model="amount"
            @blur="amount = finalInput($event, amount)"
            placeholder="实际用量"
          ><picker
            :range="exactUnits"
            :value="exactUnits.indexOf(unit)"
            @change="unit = exactUnits[Number(($event as CustomEvent).detail.value)]"
            ><view class="e-picker">{{ unit }} ▾</view></picker
          >
        </view>
        <view v-if="error" class="invalid">{{ error }}</view>
        <view class="e-actions">
          <button
            type="button"
            class="light-button"
            @click="
              key = '';
              error = '';
            "
          >
            取消
          </button><button type="button" class="light-button" @click="apply(true)">恢复自动</button
          ><button type="button" class="primary" @click="apply()">保存用量</button>
        </view>
      </view>
    </view>
  </view>
</template>

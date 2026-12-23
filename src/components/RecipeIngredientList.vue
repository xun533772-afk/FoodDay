<script setup lang="ts">
import { computed } from 'vue'
import { purchasePlan, type ScaledIngredientNeed } from '../domain/ingredients'
const props = defineProps<{ items: readonly ScaledIngredientNeed[] }>()
function display(n:number|null, unit:string) {
  if(n === null) return unit === '少许' || unit === '适量' ? unit : '待补足'
  return `${n > 0 && n < 0.001 ? '<0.001' : Number(n.toFixed(3))} ${unit}`
}
const rows = computed(() => props.items.map(item => {
  const {cooking,purchase} = purchasePlan(item.quantity,item.unit)
  return { ...item.ingredient, actual:display(cooking,item.unit), suggested:purchase === null ? '待补足' : display(purchase,item.unit) }
}))
</script>
<template>
  <view class="ingredient-list">
    <view class="ingredient-row head"><text>名称</text><text>烹饪用量</text><text>建议采购</text></view>
    <view v-for="row in rows" :key="row.ingredientId" class="ingredient-line">
      <view class="ingredient-row"><text>{{row.name}}</text><text class="ingredient-quantity">{{row.actual}}</text><text>{{row.suggested}}</text></view>
      <text v-if="row.note" class="ingredient-note">{{row.note}}</text>
    </view>
  </view>
</template>

import type { RecipeIngredientUnit } from '../domain/recipe-types'

export interface IngredientDefinition {
  id: string
  name: string
  aliases: readonly string[]
  category: string
  baseUnit: RecipeIngredientUnit
}

const definitions: readonly [string, string, readonly string[], string, IngredientDefinition['baseUnit']][] = [
  ['chicken_wing', '鸡翅', ['鸡翅中'], '肉禽', 'g'],
  ['pork_rib', '排骨', ['猪排骨'], '肉禽', 'g'],
  ['pork_belly', '五花肉', ['猪五花'], '肉禽', 'g'],
  ['pork', '猪肉', ['瘦肉', '里脊肉'], '肉禽', 'g'],
  ['chicken_breast', '鸡胸肉', ['鸡胸'], '肉禽', 'g'],
  ['chicken_thigh', '鸡腿肉', ['去骨鸡腿'], '肉禽', 'g'],
  ['beef', '牛肉', ['牛里脊'], '肉禽', 'g'],
  ['fish', '鲈鱼', ['鲈鱼段'], '水产', 'g'],
  ['shrimp', '虾仁', ['鲜虾仁'], '水产', 'g'],
  ['prawn', '大虾', ['基围虾'], '水产', 'g'],
  ['egg', '鸡蛋', ['蛋'], '蛋奶', '个'],
  ['salted_duck_egg', '咸鸭蛋', ['咸蛋'], '蛋奶', '个'],
  ['tofu', '豆腐', ['北豆腐'], '豆制品', 'g'],
  ['tomato', '番茄', ['西红柿'], '蔬菜', 'g'],
  ['potato', '土豆', ['马铃薯'], '蔬菜', 'g'],
  ['green_pepper', '青椒', ['青辣椒'], '蔬菜', 'g'],
  ['chili', '小米椒', ['小辣椒'], '蔬菜', '个'],
  ['eggplant', '茄子', ['紫茄子'], '蔬菜', 'g'],
  ['cucumber', '黄瓜', ['青瓜'], '蔬菜', 'g'],
  ['carrot', '胡萝卜', ['红萝卜'], '蔬菜', 'g'],
  ['onion', '洋葱', ['洋葱头'], '蔬菜', 'g'],
  ['wood_ear', '木耳', ['黑木耳'], '菌菇', 'g'],
  ['salt', '盐', ['食盐'], '调味', 'g'],
  ['water_spinach', '空心菜', ['蕹菜'], '蔬菜', 'g'],
  ['broccoli', '西兰花', ['绿花椰菜'], '蔬菜', 'g'],
  ['lettuce', '生菜', ['罗马生菜'], '蔬菜', 'g'],
  ['cabbage', '包菜', ['圆白菜', '卷心菜'], '蔬菜', 'g'],
  ['romaine', '油麦菜', ['油荬菜'], '蔬菜', 'g'],
  ['celery', '芹菜', ['西芹'], '蔬菜', 'g'],
  ['chives', '韭菜', ['韭菜叶'], '蔬菜', 'g'],
  ['spinach', '菠菜', ['菠菜叶'], '蔬菜', 'g'],
  ['bean_sprout', '豆芽', ['绿豆芽'], '蔬菜', 'g'],
  ['green_bean', '四季豆', ['芸豆'], '蔬菜', 'g'],
  ['mushroom', '鲜香菇', ['香菇'], '菌菇', 'g'],
  ['mixed_mushroom', '菌菇', ['混合菌菇'], '菌菇', 'g'],
  ['corn', '玉米', ['甜玉米'], '蔬菜', 'g'],
  ['winter_melon', '冬瓜', ['冬瓜块'], '蔬菜', 'g'],
  ['luffa', '丝瓜', ['水瓜'], '蔬菜', 'g'],
  ['seaweed', '紫菜', ['干紫菜'], '蔬菜', 'g'],
  ['kelp', '海带', ['海带结'], '蔬菜', 'g'],
  ['yam', '山药', ['淮山'], '蔬菜', 'g'],
  ['spinach_noodle', '面条', ['挂面'], '主食', 'g'],
  ['rice', '米饭', ['熟米饭'], '主食', 'g'],
  ['rice_grain', '大米', ['粳米'], '主食', 'g'],
  ['congee_rice', '皮蛋', ['松花蛋'], '蛋奶', '个'],
  ['ginger', '姜', ['生姜'], '调味', 'g'],
  ['garlic', '蒜', ['大蒜'], '调味', '瓣'],
  ['scallion', '葱', ['香葱', '小葱'], '调味', 'g'],
  ['cooking_oil', '食用油', ['植物油'], '调味', 'ml'],
  ['soy_sauce', '生抽', ['生抽酱油'], '调味', 'ml'],
  ['dark_soy', '老抽', ['老抽酱油'], '调味', 'ml'],
  ['vinegar', '醋', ['米醋'], '调味', 'ml'],
  ['sugar', '白糖', ['砂糖'], '调味', 'g'],
  ['cooking_wine', '料酒', ['烹饪料酒'], '调味', 'ml'],
  ['starch', '淀粉', ['玉米淀粉'], '调味', 'g'],
  ['flour', '面粉', ['小麦粉'], '主食', 'g'],
  ['sesame_oil', '香油', ['芝麻油'], '调味', 'ml'],
  ['pepper', '白胡椒粉', ['胡椒粉'], '调味', 'g'],
  ['five_spice', '五香粉', ['五香料粉'], '调味', 'g'],
  ['chili_flake', '辣椒粉', ['干辣椒粉'], '调味', 'g'],
  ['doubanjiang', '豆瓣酱', ['郫县豆瓣酱'], '调味', 'g'],
  ['oyster_sauce', '蚝油', ['蚝油酱'], '调味', 'ml'],
  ['leek', '大葱', ['葱白'], '蔬菜', 'g'],
  ['cola', '可乐', ['可乐饮料'], '饮品', 'ml'],
  ['peanuts', '熟花生米', ['花生仁'], '坚果', 'g'],
  ['water', '清水', ['饮用水'], '其他', 'ml'],
  ['milk', '牛奶', ['鲜牛奶'], '蛋奶', 'ml'],
]

export const ingredientCatalog: readonly IngredientDefinition[] = definitions.map(([id, name, aliases, category, baseUnit]) => ({
  id,
  name,
  aliases,
  category,
  baseUnit,
}))

export const ingredientById = new Map(ingredientCatalog.map((ingredient) => [ingredient.id, ingredient]))

export function getIngredient(id: string): IngredientDefinition {
  const ingredient = ingredientById.get(id)
  if (!ingredient) throw new Error(`未知食材：${id}`)
  return ingredient
}





import { legacyDishes } from './domain/recipes.ts'

export const dishes = legacyDishes
export type DishId = (typeof dishes)[number]['id']
export type LocalPrefs = ReturnType<typeof defaults>

export function merge(current: number[], extra: number[]) {
  return [...new Set([...current, ...extra])].filter((id) => dishes.some((dish) => dish.id === id))
}

export function people(value: string) {
  if (!/^([1-9]|[1-9][0-9])$/.test(value)) throw Error('用餐人数须为 1–99')
  return Number(value)
}

export function cents(value: string) {
  if (value === '') return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw Error('金额格式不正确')
  const [yuan, fen = ''] = value.split('.')
  const result = Number(yuan) * 100 + Number((`${fen}00`).slice(0, 2))
  if (!Number.isSafeInteger(result) || result > 2147483647) throw Error('金额超出范围')
  return result
}

export function yuan(value: number | null) {
  return value == null ? '' : `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`
}

export function defaults() {
  return { people: '2', appetite: 100, price: '', utility: false, amount: '', stock: true, first: true }
}

export function settings(value: LocalPrefs) {
  const default_people = people(value.people)
  const takeaway_per_person = cents(value.price)
  const utility_amount = cents(value.amount)
  if (value.price !== '' && takeaway_per_person == null) throw Error('外卖参考价格式不正确')
  if (value.utility && utility_amount == null) throw Error('启用水电燃气估算时请填写金额')
  if (![80, 100, 120].includes(value.appetite)) throw Error('食量请选择正常、小食量或大食量')
  return { default_people, appetite: value.appetite, takeaway_per_person, utility_enabled: value.utility, utility_amount: value.utility ? utility_amount : null, auto_stock: value.stock, stock_first: value.first }
}


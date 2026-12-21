export const dishes = [
  { id: 1, name: '可乐鸡翅' }, { id: 2, name: '红烧排骨' }, { id: 3, name: '红烧肉' }, { id: 4, name: '青椒炒肉' }, { id: 5, name: '宫保鸡丁' },
  { id: 6, name: '鱼香肉丝' }, { id: 7, name: '土豆炖牛肉' }, { id: 8, name: '香菇滑鸡' }, { id: 9, name: '蒜香鸡翅' }, { id: 10, name: '葱爆牛肉' },
  { id: 11, name: '清蒸鲈鱼' }, { id: 12, name: '油焖大虾' }, { id: 13, name: '糖醋里脊' }, { id: 14, name: '肉末茄子' }, { id: 15, name: '辣椒炒肉' },
  { id: 16, name: '番茄炒蛋' }, { id: 17, name: '酸辣土豆丝' }, { id: 18, name: '清炒西兰花' }, { id: 19, name: '蒜蓉生菜' }, { id: 20, name: '手撕包菜' },
  { id: 21, name: '清炒油麦菜' }, { id: 22, name: '地三鲜' }, { id: 23, name: '家常豆腐' }, { id: 24, name: '韭菜炒蛋' }, { id: 25, name: '黄瓜炒蛋' },
  { id: 26, name: '蒜蓉空心菜' }, { id: 27, name: '清炒豆芽' }, { id: 28, name: '凉拌黄瓜' }, { id: 29, name: '香菇青菜' }, { id: 30, name: '干煸四季豆' },
  { id: 31, name: '紫菜蛋花汤' }, { id: 32, name: '番茄蛋汤' }, { id: 33, name: '玉米排骨汤' }, { id: 34, name: '冬瓜排骨汤' }, { id: 35, name: '菌菇汤' },
  { id: 36, name: '丝瓜蛋汤' }, { id: 37, name: '海带豆腐汤' }, { id: 38, name: '山药鸡汤' }, { id: 39, name: '蛋炒饭' }, { id: 40, name: '番茄鸡蛋面' },
  { id: 41, name: '葱油拌面' }, { id: 42, name: '扬州炒饭' }, { id: 43, name: '皮蛋瘦肉粥' }, { id: 44, name: '土豆焖饭' }, { id: 45, name: '西兰花炒鸡胸肉' },
  { id: 46, name: '虾仁蒸蛋' }, { id: 47, name: '凉拌鸡丝' }, { id: 48, name: '番茄豆腐煲' }, { id: 49, name: '香煎鸡胸肉' }, { id: 50, name: '菌菇炒虾仁' },
] as const
export type DishId = (typeof dishes)[number]['id']
export type LocalPrefs = ReturnType<typeof defaults>
export function merge(current: number[], extra: number[]) { return [...new Set([...current, ...extra])].filter((id) => dishes.some((dish) => dish.id === id)) }
export function people(value: string) { if (!/^([1-9]|[1-9][0-9])$/.test(value)) throw Error('用餐人数须为 1–99'); return Number(value) }
export function cents(value: string) {
  if (value === '') return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw Error('金额格式不正确')
  const [yuan, fen = ''] = value.split('.')
  const result = Number(yuan) * 100 + Number((`${fen}00`).slice(0, 2))
  if (!Number.isSafeInteger(result) || result > 2147483647) throw Error('金额超出范围')
  return result
}
export function yuan(value: number | null) { return value == null ? '' : `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}` }
export function defaults() { return { people: '2', appetite: 100, price: '', utility: false, amount: '', stock: true, first: true } }
export function settings(value: LocalPrefs) {
  const default_people = people(value.people)
  const takeaway_per_person = cents(value.price)
  const utility_amount = cents(value.amount)
  if (value.price !== '' && takeaway_per_person == null) throw Error('外卖参考价格式不正确')
  if (value.utility && utility_amount == null) throw Error('启用水电燃气估算时请填写金额')
  if (![80, 100, 120].includes(value.appetite)) throw Error('食量请选择正常、小食量或大食量')
  return { default_people, appetite: value.appetite, takeaway_per_person, utility_enabled: value.utility, utility_amount: value.utility ? utility_amount : null, auto_stock: value.stock, stock_first: value.first }
}



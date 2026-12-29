import { requireWriter } from './writer.ts'
import { initialSpace, restoreLegacy, validateSpace, type Space } from '../domain/workspace.ts'
import type { AppetiteFactor } from '../domain/ingredients'
import { getRecipe, getRecipeByLegacyId } from '../domain/recipes.ts'

export interface WorkspaceRepository {
  load: (people: number, appetite: AppetiteFactor) => { data: Space; warning: string }
  save: (data: Space) => Space
}
export function localWorkspace(owner: string | null): WorkspaceRepository {
  const prefix = 'foodday:full'
  function key(kind: string, version = 'v020') {
    return `${prefix}:${version}:${owner ? `${kind}:${owner}` : `guest-${kind}`}:v1`
  }
  function read(kind: string, version?: string) {
    const name = key(kind, version)
    const raw = uni.getStorageSync(name)
    return raw === '' || raw == null ? undefined : raw
  }
  return {
    load(people, appetite) {
      let data = read('workspace') as Space | undefined
      let warning = ''
      if (data === undefined) {
        // Keep the original namespace immutable. A different origin is never inspected.
        const old = (kind: string, version = 'v020') => {
          const v = uni.getStorageSync(key(kind, version).replace('foodday:full:', 'foodday:'))
          return v === '' || v == null ? undefined : v
        }
        const prior = old('workspace')
        if (prior !== undefined) {
          validateSpace(prior, owner)
          return {
            data: { ...prior, revision: owner ? Math.max(1, prior.revision) : 0 },
            warning: '已读取旧工作区。原记录保留，后续修改另存。',
          }
        }
        const items = old('selection') ?? old('menu') ?? old('menu', 'v010') ?? [],
          favorites = old('favorites') ?? []
        if (!Array.isArray(items) || !Array.isArray(favorites)) throw Error('旧数据格式异常')
        if (
          items.some((i) =>
            typeof i === 'number'
              ? !getRecipeByLegacyId(i)
              : !getRecipe(typeof i === 'string' ? i : i?.id),
          ) ||
          favorites.some((i) => !getRecipe(i))
        )
          warning = '部分旧记录未识别，原数据已保留。'
        data = restoreLegacy(initialSpace(owner, people, appetite), items, favorites)
      }
      validateSpace(data, owner)
      return { data, warning }
    },
    save(space) {
      validateSpace(space, owner)
      const stored = read('workspace')
      if ((stored?.revision ?? 0) !== space.revision)
        throw Error('本机数据已在其他窗口更新，请刷新后重试')
      const next = { ...space, revision: space.revision + 1 }
      requireWriter()
      const copy = JSON.parse(JSON.stringify(next))
      uni.setStorageSync(key('workspace'), copy)
      if (JSON.stringify(read('workspace')) !== JSON.stringify(copy)) throw Error('存储核对失败')
      return next
    },
  }
}

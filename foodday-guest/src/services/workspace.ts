import { requireWriter } from './writer.ts'
import { initialSpace, restoreLegacy, validateSpace, type Space } from '../domain/workspace.ts'
import type { AppetiteFactor } from '../domain/ingredients'
import { getRecipe, getRecipeByLegacyId } from '../domain/recipes.ts'

export interface WorkspaceRepository {
  load: (people: number, appetite: AppetiteFactor) => { data: Space; warning: string }
  save: (data: Space) => Space
}
export function localWorkspace(owner: string | null): WorkspaceRepository {
  const prefix = 'foodday:fe-g-preview'
  function key(kind: string, version = 'v020') {
    return `${prefix}:${version}:${owner ? `${kind}:${owner}` : `guest-${kind}`}:v1`
  }
  function read(kind: string, version?: string) {
    const raw = uni.getStorageSync(key(kind, version))
    return raw === '' || raw == null ? undefined : raw
  }
  return {
    load(people, appetite) {
      let data = read('workspace') as Space | undefined
      let warning = ''
      if (!data) {
        const items = read('selection') ?? read('menu') ?? read('menu', 'v010') ?? [],
          favorites = read('favorites') ?? []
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
      requireWriter(); uni.setStorageSync(key('workspace'), JSON.parse(JSON.stringify(next)))
      return next
    },
  }
}

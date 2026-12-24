import { reconcileShopping } from './domain/shopping'
import { recommendRecipes, filterRecommendationCandidates } from './domain/recommendations'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { useFooddayStore } from './stores'
import { publicRecipes } from './data/recipes'
import {
  toggleFavorite,
  previewFavoriteTransfer,
  type FavoriteTransferChoice,
} from './domain/favorites'
import { filterRecipes, getRecipe } from './domain/recipes'
import type { Recipe, RecipeCategory } from './domain/recipe-types'
import { scaleRecipe, type AppetiteFactor, type PortionFactor } from './domain/ingredients'
import {
  initialSpace,
  addDish,
  removeDish,
  removeDishes,
  setPortion,
  applySettings,
  makeDraft,
  saveTemplate,
  dropTemplate,
  transfer,
  type Draft,
  type Space,
  type Settings,
} from './domain/workspace'
import { localWorkspace } from './services/workspace'

const validPeople = (n: number) => Number.isInteger(n) && n >= 1 && n <= 99
export const useRecipeStore = defineStore('recipes', () => {
  const app = useFooddayStore()
  const fixture = import.meta.env.VITE_FOODDAY_FIXTURE === '1' && !app.pagesDemo
  const testOwner = ref<string | null>(
    fixture ? uni.getStorageSync('foodday:fixture:profile') || null : null,
  )
  const owner = computed(() => (fixture ? testOwner.value : (app.session?.user.id ?? null)))
  const space = shallowRef(initialSpace(null, 2, 1))
  const current = computed(
    () => space.value.drafts.find((d) => d.id === space.value.current) as Draft,
  )
  const menu = computed(() => current.value.items)
  const picked = computed(() => menu.value.map((i) => i.recipeId))
  const dishes = computed(() => menu.value.map((i) => i.snapshot))
  const catalog = computed(() => [...publicRecipes, ...space.value.recipes])
  const favoriteIds = computed(() => space.value.favorites)
  const library = ref<'all' | 'private' | 'favorites'>('all')
  const allTags = computed(() => [...new Set(catalog.value.flatMap((i) => i.tags))])
  const sourceFor = (id: string) => getRecipe(id) ?? space.value.recipes.find((i) => i.id === id)
  const query = ref(''),
    category = ref<RecipeCategory | null>(null),
    tags = ref<string[]>([]),
    onlyFavorites = ref(false),
    min = ref(''),
    max = ref('')
  const selected = ref<string | null>(null),
    fromMenu = ref(false),
    people = ref('2'),
    appetite = ref<AppetiteFactor>(1),
    portion = ref<PortionFactor>(1)
  const chosen = computed(() => menu.value.find((i) => i.recipeId === selected.value))
  const recipe = computed(() =>
    selected.value
      ? fromMenu.value
        ? chosen.value?.snapshot
        : sourceFor(selected.value)
      : undefined,
  )
  const outdated = computed(
    () =>
      !!chosen.value &&
      chosen.value.snapshot.seedVersion !== sourceFor(chosen.value.recipeId)?.seedVersion,
  )
  const valid = computed(() => validPeople(Number(people.value)))
  const needs = computed(() =>
    valid.value && recipe.value
      ? scaleRecipe(
          recipe.value,
          Number(people.value),
          appetite.value,
          portion.value,
          new Map(
            Object.entries(
              outdated.value && !fromMenu.value ? {} : (chosen.value?.overrides ?? {}),
            ),
          ),
        )
      : [],
  )
  const editor = shallowRef<{ source?: Recipe } | null>(null),
    dirty = ref(false)
  const message = ref(''),
    warning = ref(''),
    blocked = ref(false),
    showTransfer = ref(false),
    guestIds = ref<string[]>([])
  const diff = computed(() =>
    previewFavoriteTransfer(new Set(guestIds.value), new Set(favoriteIds.value)),
  )
  const dialog = shallowRef<{
    title: string
    body: string
    actions: { label: string; run: () => void; danger?: boolean }[]
  } | null>(null)
  function ask(title: string, body: string, actions: NonNullable<typeof dialog.value>['actions']) {
    dialog.value = { title, body, actions }
  }
  function guard(run: () => void) {
    if (!dirty.value) return run()
    ask('放弃未保存的修改？', '离开后无法恢复刚才的输入。', [
      {
        label: '放弃修改',
        run: () => {
          dirty.value = false
          run()
        },
      },
    ])
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  function notify(text: string) {
    clearTimeout(timer)
    message.value = text
    timer = setTimeout(() => {
      message.value = ''
    }, 3000)
  }
  function scroll(top = 0) {
    void nextTick().then(() => uni.pageScrollTo({ scrollTop: top, duration: 0 }))
  }
  function close(restore = true) {
    if (restore && fromMenu.value) app.tab = 'shopping'
    editor.value = null
    dirty.value = false
    selected.value = null
    message.value = ''
    fromMenu.value = false
    scroll(restore ? lastScroll : 0)
  }
  function clearFilters() {
    query.value = min.value = max.value = message.value = ''
    tags.value = []
    category.value = null
    onlyFavorites.value = false
  }
  function switchLibrary(tab: typeof library.value) {
    library.value = tab
    clearFilters()
  }
  function toggleTag(tag: string) {
    tags.value = tags.value.includes(tag)
      ? tags.value.filter((t) => t !== tag)
      : [...tags.value, tag]
  }
  const badTime = computed(
    () =>
      [min.value, max.value].some((v) => v && (!Number.isInteger(Number(v)) || Number(v) < 1)) ||
      Boolean(min.value && max.value && Number(min.value) > Number(max.value)),
  )
  const matches = computed(() =>
    badTime.value
      ? []
      : filterRecipes(library.value === 'private' ? space.value.recipes : catalog.value, {
          query: query.value,
          category: category.value,
          tags: tags.value,
          onlyFavorites: onlyFavorites.value || library.value === 'favorites',
          favoriteIds: new Set(favoriteIds.value),
          minMinutes: Number(min.value) || null,
          maxMinutes: Number(max.value) || null,
        }),
  )
  const recommending = ref(false),
    suggestionId = ref<string | null>(null)
  const candidates = computed(() =>
    filterRecommendationCandidates(matches.value, { excludeIds: new Set(picked.value) }),
  )
  const suggestion = computed(() => candidates.value.find((r) => r.id === suggestionId.value))
  function shuffle() {
    recommending.value = true
    suggestionId.value =
      recommendRecipes(candidates.value, { previousId: suggestionId.value ?? undefined })[0]?.recipe
        .id ?? null
  }
  watch(candidates, () => {
    if (recommending.value && !suggestion.value) shuffle()
  })
  let lastScroll = 0
  function defaults() {
    const n = Number(app.prefs.people)
    return {
      people: validPeople(n) ? n : 2,
      appetite: (app.prefs.appetite === 80
        ? 0.8
        : app.prefs.appetite === 120
          ? 1.2
          : 1) as AppetiteFactor,
    }
  }
  function load() {
    dialog.value = null
    showTransfer.value = false
    guestIds.value = []
    recommending.value = false
    suggestionId.value = null
    lastScroll = 0
    close(false)
    switchLibrary('all')
    warning.value = ''
    blocked.value = false
    const { people, appetite } = defaults()
    space.value = initialSpace(owner.value, people, appetite)
    try {
      const stored = localWorkspace(owner.value, fixture).load(people, appetite)
      space.value = stored.data
      warning.value = stored.warning
    } catch {
      blocked.value = true
      warning.value = '本机记录异常，已停止写入。请保留原数据并检查存储。'
      return
    }
    if (owner.value) {
      try {
        guestIds.value = localWorkspace(null, fixture).load(2, 1).data.favorites
        showTransfer.value =
          !!guestIds.value.length &&
          !!(diff.value.accountOnly.length || diff.value.localOnly.length)
      } catch {
        warning.value = '无法读取游客收藏，已跳过差异预览。'
      }
    }
  }
  watch([owner, () => app.ready], load, { immediate: true })
  function profile(id: string | null) {
    if (!fixture) return
    if (testOwner.value === id) return
    guard(() => {
      uni.setStorageSync('foodday:fixture:profile', id ?? '')
      testOwner.value = id
      app.tab = 'recipes'
    })
  }
  function commit(data: Space, text: string) {
    if (blocked.value || data.ownerId !== owner.value) {
      notify('当前数据不可写，请刷新重试')
      return false
    }
    try {
      space.value = localWorkspace(owner.value, fixture).save(data)
      notify(text)
      return true
    } catch (e) {
      notify(
        e instanceof Error && e.message.includes('窗口')
          ? e.message
          : '本机保存失败，请检查存储后重试',
      )
      return false
    }
  }
  function confirmTransfer(choice: FavoriteTransferChoice) {
    const label = {
      'keep-local': '使用本机收藏替换账号收藏',
      'keep-account': '保留账号收藏',
      merge: '合并收藏',
    }[choice]
    ask(
      `${label}？`,
      choice === 'keep-local'
        ? `仅替换当前设备的账号收藏（${favoriteIds.value.length} → ${guestIds.value.length} 道）。移除账号独有 ${diff.value.accountOnly.length} 道，新增 ${diff.value.localOnly.length} 道。游客列表不变，未同步云端。`
        : '游客列表不变，操作仅限当前设备。',
      [
        {
          label: '确认选择',
          run: () => {
            try {
              const ids = localWorkspace(null, fixture).load(2, 1).data.favorites
              if (JSON.stringify(ids) !== JSON.stringify(guestIds.value)) {
                guestIds.value = ids
                notify('游客收藏已变化，请重新确认')
                return
              }
              if (
                choice === 'keep-account' ||
                commit(transfer(space.value, ids, choice), '收藏已在本机保存')
              )
                showTransfer.value = false
            } catch {
              notify('无法处理收藏，请重新检查本机数据')
            }
          },
        },
      ],
    )
  }
  function favorite(id: string) {
    if (!sourceFor(id)) return
    const favorites = [...toggleFavorite(new Set(favoriteIds.value), id)]
    commit({ ...space.value, favorites }, favorites.includes(id) ? '已收藏到本机' : '已取消收藏')
  }
  function startEdit(source?: Recipe) {
    if (!owner.value) {
      notify('私人菜谱需要登录，游客版仅支持公共菜谱')
      return
    }
    editor.value = { source }
    scroll()
  }
  function saveRecipe(r: Recipe) {
    if (!commit(saveTemplate(space.value, r), '私人菜谱已保存到本机')) return
    dirty.value = false
    editor.value = null
    selected.value = null
    library.value = 'private'
    clearFilters()
    notify('私人菜谱已保存到本机')
    scroll()
  }
  function deleteRecipe(id: string) {
    const refs = space.value.drafts.filter((d) => d.items.some((i) => i.recipeId === id))
    ask(
      '删除私人菜谱？',
      refs.length
        ? `已加入 ${refs.length} 份菜单（${refs.map((d) => d.name).join('、')}）。将保留菜单中的原菜谱和用量，并移除收藏。`
        : '菜谱和对应收藏会从本机移除。',
      [
        {
          label: '确认删除',
          run: () => {
            if (commit(dropTemplate(space.value, id), '私人菜谱已删除')) {
              close(false)
              notify('已删除菜谱，原菜单不变')
            }
          },
        },
      ],
    )
  }
  function selectDraft(id: string) {
    commit({ ...space.value, current: id }, '已切换当前菜单')
  }
  function saveDraft(d: Draft, feedback = '菜单已在本机保存') {
    try {
      d = reconcileShopping(d)
    } catch {
      notify('用量异常，请核对菜单')
      return false
    }
    const drafts = space.value.drafts.map((row) => (row.id === d.id ? d : row))
    return commit({ ...space.value, drafts }, feedback)
  }
  function createDraft(d: Draft) {
    return commit(
      { ...space.value, drafts: [...space.value.drafts, d], current: d.id },
      '已新建菜单',
    )
  }
  function blankDraft() {
    const { people, appetite } = defaults()
    return makeDraft(owner.value, people, appetite, '')
  }
  // Keep the dialog bound to the exact workspace snapshot the user reviewed.
  function stillCurrent(draft: Draft, revision: number) {
    if (
      current.value === draft &&
      space.value.revision === revision &&
      owner.value === draft.ownerId
    )
      return true
    notify('当前菜单已变化，请重新选择')
    return false
  }
  function confirmRemove(ids: readonly string[], done: () => void) {
    const draft = current.value,
      revision = space.value.revision
    const targets = [...ids]
    const selected = new Set(targets)
    const names = draft.items
      .filter((dish) => selected.has(dish.recipeId))
      .map((dish) => dish.snapshot.name)
    if (!names.length || names.length !== targets.length)
      return notify('所选菜品已变化，请重新选择')
    const remaining = draft.items.length - names.length
    const result = remaining
      ? `剩余 ${remaining} 道，采购需求将重新计算。`
      : '将保留空菜单和用餐设置。'
    const title = names.length === 1 ? `移除「${names[0]}」？` : `移除选中的 ${names.length} 道菜？`
    const list = names.length === 1 ? '这道菜' : `：${names.join('、')}`
    ask(title, `从「${draft.name}」移除${list}。${result}额外购买项目保留。`, [
      {
        label: '确认移除',
        danger: true,
        run: () => {
          if (!stillCurrent(draft, revision)) return
          const next = removeDishes(draft, targets)
          if (
            saveDraft(
              next,
              remaining ? `已移除 ${names.length} 道菜，清单已更新` : '已移除全部菜品，菜单已保留',
            )
          )
            done()
        },
      },
    ])
  }
  function deleteDraft() {
    const draft = current.value,
      revision = space.value.revision
    const id = draft.id
    ask(
      '删除整份菜单？',
      `将删除「${draft.name}」中的全部 ${draft.items.length} 道菜、手动用量、采购计划、勾选及 ${draft.shopping?.extras?.length ?? 0} 个额外购买项目。其他菜单和菜谱库不受影响。此操作无法撤销。`,
      [
        {
          label: '确认删除整份菜单',
          danger: true,
          run: () => {
            if (!stillCurrent(draft, revision)) return
            const drafts = space.value.drafts.filter((d) => d.id !== id)
            if (!drafts.length) drafts.push({ ...blankDraft(), name: '今天的菜单' })
            commit({ ...space.value, drafts, current: drafts[0].id }, '菜单已删除')
          },
        },
      ],
    )
  }
  function adjusted(d: Draft, settings: Partial<Settings>, done: (next: Draft) => void) {
    if (
      settings.people !== undefined &&
      (settings.people !== d.people || d.items.some((i) => i.legacyPeople !== undefined)) &&
      d.items.some((i) => Object.keys(i.overrides).length)
    ) {
      ask('人数已修改', '菜单里有手动用量。保留会固定这些数量，重置会按新人数重新计算。', [
        { label: '保留手动用量', run: () => done(applySettings(d, settings, 'keep')) },
        { label: '重置并重算', run: () => done(applySettings(d, settings, 'reset')) },
      ])
      return
    }
    done(applySettings(d, settings))
  }
  function changeMenu(id: string, detail = false) {
    const d = current.value,
      existing = d.items.find((i) => i.recipeId === id)
    if (!detail && existing) {
      saveDraft(removeDish(d, id))
      return
    }
    const r = existing?.snapshot ?? sourceFor(id)
    if (!r || (detail && !valid.value)) return
    if (detail && outdated.value && !fromMenu.value) {
      notify('这道菜在菜单中保留了旧版，请从菜单调整或移除后重新添加')
      return
    }
    function finish(next: Draft) {
      if (!r) return
      const p = detail ? portion.value : 1
      const updated = existing ? setPortion(next, id, p) : addDish(next, r, p)
      if (saveDraft(updated)) notify(existing ? '已更新当前菜单份量' : '已加入当前菜单')
    }
    if (!detail) return finish(d)
    const settings: Partial<Settings> = {}
    if (Number(people.value) !== (existing?.legacyPeople ?? d.people))
      settings.people = Number(people.value)
    if (appetite.value !== (existing?.legacyAppetite ?? d.appetiteFactor))
      settings.appetiteFactor = appetite.value
    adjusted(d, settings, finish)
  }
  function open(id: string, snapshot = false) {
    fromMenu.value = snapshot
    selected.value = id
    const d = current.value
    people.value = String(chosen.value?.legacyPeople ?? d.people)
    appetite.value = chosen.value?.legacyAppetite ?? d.appetiteFactor
    portion.value = chosen.value?.portionFactor ?? 1
    message.value = ''
    lastScroll = app.tab === 'recipes' && typeof window !== 'undefined' ? window.scrollY : 0
    scroll()
  }
  function randomRecipe() {
    const choices = candidates.value
    if (!choices.length) {
      notify('没有可再加入的菜谱，请放宽筛选条件')
      return
    }
    const choice = recommendRecipes(choices)[0].recipe
    changeMenu(choice.id)
    if (picked.value.includes(choice.id)) notify(`已加入菜单 · ${choice.name}`)
  }
  return {
    fixture,
    profile,
    owner,
    space,
    current,
    menu,
    picked,
    dishes,
    catalog,
    sourceFor,
    favoriteIds,
    library,
    switchLibrary,
    allTags,
    query,
    category,
    tags,
    onlyFavorites,
    min,
    max,
    selected,
    fromMenu,
    people,
    appetite,
    portion,
    chosen,
    recipe,
    outdated,
    valid,
    needs,
    editor,
    dirty,
    message,
    warning,
    dialog,
    ask,
    guard,
    showTransfer,
    diff,
    confirmTransfer,
    notify,
    scroll,
    close,
    clearFilters,
    toggleTag,
    badTime,
    matches,
    favorite,
    startEdit,
    saveRecipe,
    deleteRecipe,
    selectDraft,
    saveDraft,
    createDraft,
    blankDraft,
    deleteDraft,
    confirmRemove,
    adjusted,
    changeMenu,
    open,
    randomRecipe,
    recommending,
    suggestion,
    candidates,
    shuffle,
  }
})

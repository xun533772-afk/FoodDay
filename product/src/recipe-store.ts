import { reconcileShopping } from './domain/shopping.ts'
import { recommendRecipes, filterRecommendationCandidates } from './domain/recommendations.ts'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { useFooddayStore } from './stores.ts'
import { publicRecipes } from './data/recipes.ts'
import {
  toggleFavorite,
  previewFavoriteTransfer,
  type FavoriteTransferChoice,
} from './domain/favorites.ts'
import { filterRecipes, getRecipe } from './domain/recipes.ts'
import type { Recipe, RecipeCategory } from './domain/recipe-types.ts'
import { scaleRecipe, type AppetiteFactor, type PortionFactor } from './domain/ingredients.ts'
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
} from './domain/workspace.ts'
import { localWorkspace } from './services/workspace.ts'

const validPeople = (n: number) => Number.isInteger(n) && n >= 1 && n <= 99
import { writable } from './services/writer.ts'
import { openSync, type Status } from './services/sync.ts'
import { gateway } from './services/rpc.ts'
import { scopedClient } from './services/supabase.ts'
import type { Gateway } from './services/commands.ts'

const labels: Record<string, string> = {
  local: '等待读取',
  queued: '已保存在本机，等待同步',
  offline: '离线，变更保留在本机',
  syncing: '同步中',
  synced: '已同步',
  editing: '正在编辑，稍后请刷新',
  retry: '同步未完成，已保留本机内容，请检查网络后重试',
  receipt: '回执异常，保留原请求',
  auth: '请重新登录原账号',
  conflict: '版本或请求冲突，已暂停',
  review: '数据不一致，请核对',
  rejected: '请求被拒绝，已暂停',
  legacy_review_required: '旧资料保留在本机，请核对后再处理',
  stale: '其他窗口已更新，请重新打开',
  storage: '本机存储异常，已暂停',
  incomplete: '读取不完整，已保留本机数据',
  invalid: '请求格式异常，已暂停',
}
export function recipeStoreFor(connect: (owner: string, active: () => boolean) => Gateway) {
  return defineStore('recipes', () => {
    const app = useFooddayStore()
    const owner = computed(() => (app.recoveryPending ? null : (app.session?.user.id ?? null)))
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
    function ask(
      title: string,
      body: string,
      actions: NonNullable<typeof dialog.value>['actions'],
    ) {
      const generation = epoch
      dialog.value = {
        title, body,
        actions: actions.map(action => ({
          ...action,
          run: () => {
            if (generation === epoch) action.run()
          },
        })),
      }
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
        recommendRecipes(candidates.value, { previousId: suggestionId.value ?? undefined })[0]
          ?.recipe.id ?? null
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
    const editingMenu = ref(false)
    const status = ref<Status | null>(null)
    const awaitingWorkspace = computed(() => !!owner.value && !status.value?.ready)
    const syncText = computed(() => {
      const state = status.value
      if (!state) return warning.value
      const { phase, pending, confirmed } = state
      if (!state.ready) {
        if (phase === 'local' || phase === 'syncing') return '正在读取账号的菜单、收藏和采购清单…'
        if (phase === 'offline') return '当前离线，请联网后完成首次读取。'
        if (phase === 'retry') return '账号数据读取失败，请检查网络后重试。'
      }
      return [
        labels[phase] ?? '待核对',
        pending ? `本机已保存，${pending} 项待同步` : '',
        confirmed ? `${confirmed} 项已提交，等待核对` : '',
      ].filter(Boolean).join(' · ')
    })
    let link: ReturnType<typeof openSync> | undefined,
      epoch = 0,
      previewed = false
    function shutdown() {
      epoch++
      clearTimeout(timer)
      link?.close()
      link = undefined
      blocked.value = true
    }
    function refresh() {
      return link?.refresh()
    }
    function network(up: boolean) {
      return link?.network(up)
    }
    async function resolveConflict() {
      const bound = link,
        stamp = bound?.stamp()
      if (!bound || !stamp || !status.value?.held) return
      const reviewed = await bound.preview(stamp).catch(() => null)
      if (link !== bound) return
      if (!reviewed) {
        notify('暂时无法核对，请结束编辑并检查连接')
        return
      }
      const local = space.value,
        remote = reviewed.drafts.find((d) => d.id === local.current)
      const summary = `当前菜单「${current.value.name}」本机版本 ${current.value.version}，云端${remote ? `版本 ${remote.version}「${remote.name}」` : '无对应菜单'}。菜单、私菜、收藏数量分别为本机 ${local.drafts.length}/${local.recipes.length}/${local.favorites.length}，云端 ${reviewed.drafts.length}/${reviewed.recipes.length}/${reviewed.favorites.length}。`
      ask(
        '保留副本并采用云端版本？',
        summary +
          `已成功待核对 ${status.value.confirmed} 条。将另存本机副本，停止发送全部 ${status.value?.pending} 条待处理请求。已完成的操作不会撤销。取消则继续暂停。`,
        [
          {
            label: '另存本机副本并读取云端',
            run: () => {
              if (link === bound)
                void bound.acceptCloud(stamp, reviewed).catch(() => {
                  if (link === bound) notify('未替换本机内容，请检查连接或存储')
                })
            },
          },
        ],
      )
    }
    function inspectBackup() {
      const bound = link
      if (!bound) return
      try {
        const prior = bound.readBackup()
        if (!prior) return notify('当前账号尚无冲突副本')
        ask(
          '本机冲突副本 · 只读',
          `菜单 ${prior.space.drafts.map((d) => d.name).join('、')}，私菜 ${prior.space.recipes.length}，收藏 ${prior.space.favorites.length}。已成功待核对 ${prior.confirmed}，未发送完 ${prior.pending}。下载内容仅含旧工作区，不会重新发送请求。文件包含个人资料，请妥善保存。`,
          [
            {
              label: '下载本机数据副本',
              run: () => {
                if (link !== bound || !writable() || owner.value !== prior.space.ownerId) return
                const url = URL.createObjectURL(
                  new Blob([JSON.stringify(prior.space)], { type: 'application/json' }),
                )
                const a = document.createElement('a')
                a.href = url
                a.download = 'FoodDay-local-review.json'
                a.click()
                setTimeout(() => URL.revokeObjectURL(url), 30000)
              },
            },
          ],
        )
      } catch {
        notify('副本异常，原记录已保留')
      }
    }
    let lastDish = '', lastTap = 0, lastRandomTap: number | undefined
    function load() {
      lastDish = ''
      lastRandomTap = undefined
      editingMenu.value = false
      link?.close()
      link = undefined
      status.value = null
      previewed = false
      const generation = ++epoch
      clearTimeout(timer)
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
      const prefs = defaults()
      people.value = String(prefs.people)
      appetite.value = prefs.appetite
      portion.value = 1
      space.value = initialSpace(owner.value, prefs.people, prefs.appetite)
      try {
        if (app.recoveryPending) {
          blocked.value = true
          return
        }
        const stored = localWorkspace(owner.value).load(prefs.people, prefs.appetite)
        space.value = stored.data
        warning.value = stored.warning
        const who = owner.value
        if (who && !app.pagesDemo) {
          const active = () =>
            writable() && generation === epoch && owner.value === who && !app.recoveryPending
          if (!active()) {
            blocked.value = true
            return
          }
          link = openSync(
            who,
            stored.data,
            {
              get: (k) => {
                const raw = uni.getStorageSync(k)
                return raw === '' || raw == null ? undefined : raw
              },
              set: (k, v) => uni.setStorageSync(k, v),
            },
            connect(who, active),
            (next, state) => {
              if (!active()) return
              status.value = state
              if (
                space.value.revision !== next.revision ||
                space.value.current !== next.current ||
                !link
              )
                space.value = next
              if (!previewed && state.phase === 'synced') {
                previewed = true
                showTransfer.value =
                  !!guestIds.value.length &&
                  !!(diff.value.accountOnly.length || diff.value.localOnly.length)
              }
            },
            () =>
              !editingMenu.value &&
              !dirty.value &&
              !editor.value &&
              !dialog.value &&
              !showTransfer.value,
          )
          void network(typeof navigator === 'undefined' || navigator.onLine !== false)
        }
      } catch {
        blocked.value = true
        warning.value = '本机记录异常，已停止写入。请保留原数据并检查存储。'
        return
      }
      if (owner.value) {
        try {
          guestIds.value = localWorkspace(null).load(2, 1).data.favorites
          showTransfer.value =
            !link &&
            !!guestIds.value.length &&
            !!(diff.value.accountOnly.length || diff.value.localOnly.length)
        } catch {
          warning.value = '无法读取游客收藏，已跳过差异预览。'
        }
      }
    }
    watch([owner, () => app.ready, () => app.recoveryPending], load, {
      immediate: true,
      flush: 'sync',
    })
    function commit(data: Space, text: string) {
      if (link && !status.value?.ready && !status.value?.held) {
        notify('请先完成首次云端读取')
        return false
      }
      if (status.value?.held) {
        notify('同步已暂停，请先核对并处理冲突')
        return false
      }
      if (blocked.value || data.ownerId !== owner.value || (owner.value && !link)) {
        notify('当前数据不可写，请刷新重试')
        return false
      }
      try {
        if (link) link.edit(data)
        else space.value = localWorkspace(owner.value).save(data)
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
      if (
        link &&
        (!status.value?.ready ||
          status.value?.held ||
          status.value?.pending ||
          status.value?.confirmed ||
          !showTransfer.value)
      )
        return
      const reviewed = space.value
      const label = {
        'keep-local': '使用本机收藏替换账号收藏',
        'keep-account': '保留账号收藏',
        merge: '合并收藏',
      }[choice]
      ask(
        `${label}？`,
        link
          ? choice === 'keep-account'
            ? '保留账号收藏，游客列表不变。'
            : `确认后按条同步到当前账号，游客列表不变。${choice === 'keep-local' ? `将移除账号独有 ${diff.value.accountOnly.length} 道。` : '只新增游客独有收藏。'}`
          : choice === 'keep-local'
            ? `仅替换当前设备的账号收藏（${favoriteIds.value.length} → ${guestIds.value.length} 道）。移除账号独有 ${diff.value.accountOnly.length} 道，新增 ${diff.value.localOnly.length} 道。游客列表不变，未同步云端。`
            : '游客列表不变，操作仅限当前设备。',
        [
          {
            label: '确认选择',
            run: () => {
              try {
                if (space.value !== reviewed) {
                  notify('账号收藏已变化，请重新确认')
                  return
                }
                const ids = localWorkspace(null).load(2, 1).data.favorites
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
      if (d.ownerId !== owner.value || d.id !== current.value.id || d.version < current.value.version) {
        notify('当前菜单已变化，请重新选择')
        return false
      }
      const drafts = space.value.drafts.map((row) => (row.id === d.id ? d : row))
      return commit({ ...space.value, drafts }, feedback)
    }
    function createDraft(d: Draft) {
      if (d.ownerId !== owner.value || space.value.drafts.some(row => row.id === d.id)) return false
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
      const title =
        names.length === 1 ? `移除「${names[0]}」？` : `移除选中的 ${names.length} 道菜？`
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
                remaining
                  ? `已移除 ${names.length} 道菜，清单已更新`
                  : '已移除全部菜品，菜单已保留',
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
      // The card toggles from add to remove in place. Ignore a second tap on that same control.
      const control = `${d.id}:${id}:${detail}`
      const now = Date.now()
      if (control === lastDish && now >= lastTap && now - lastTap < 350) return
      function rememberTap() {
        lastDish = control
        lastTap = now
      }
      if (!detail && existing) {
        if (saveDraft(removeDish(d, id), '已从当前菜单移除')) rememberTap()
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
        if (saveDraft(updated, existing ? '已更新当前菜单份量' : '已加入当前菜单')) rememberTap()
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
      const now = Date.now()
      if (lastRandomTap !== undefined && now >= lastRandomTap && now - lastRandomTap < 350) return
      const choices = candidates.value
      if (!choices.length) {
        notify('没有可再加入的菜谱，请放宽筛选条件')
        return
      }
      const choice = recommendRecipes(choices)[0].recipe
      changeMenu(choice.id)
      if (picked.value.includes(choice.id)) {
        lastRandomTap = now
        notify(`已加入菜单 · ${choice.name}`)
      }
    }
    return {
      editingMenu,
      status,
      awaitingWorkspace,
      syncText,
      shutdown,
      refresh,
      network,
      resolveConflict,
      inspectBackup,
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
}
export const useRecipeStore = recipeStoreFor((owner, active) =>
  gateway(scopedClient(owner, active), owner, active),
)

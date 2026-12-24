import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launchApp } from './browser-app.mjs'
const fixture = process.env.FOODDAY_FIXTURE === '1'
const capture = process.env.FOODDAY_CAPTURE_E === '1'
const out = '本地支持资料/产品截图/V0.2.0/阶段E'
const nav = (p, text) => p.locator('.bottom-nav uni-button').filter({ hasText: text }).click()
const btn = (p, text) => p.getByText(text, { exact: true }).click()
const card = (p, name) => p.locator('.recipe-card-v020').filter({ hasText: name })
const profile = (p, id) => p.locator('.fixture-bar uni-button').filter({ hasText: id }).click()
const input = (p, cls, value) => p.locator(`.${cls} input`).fill(value)
const modal = (p, text) => p.locator('.e-modal').getByText(text, { exact: true }).click()
const shot = async (p, label) => {
  if (!capture) return
  await mkdir(out, { recursive: true })
  const { width, height } = p.viewportSize()
  await p.screenshot({ path: `${out}/${label}-${width}x${height}.png` })
}
async function check(p, label, anchor) {
  await p.locator('.action-message').waitFor({ state: 'hidden' })
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate((sel) => {
      if (sel) document.querySelector(sel).scrollIntoView({ block: 'start' })
      else window.scrollTo(0, 0)
    }, anchor)
    const state = await p.evaluate(() => {
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect(),
        page = document.querySelector('.page').getBoundingClientRect()
      const modal = document.querySelector('.e-modal')?.getBoundingClientRect()
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        nav: innerWidth >= 1024 ? nav.right <= page.left : Math.abs(nav.bottom - innerHeight) < 1,
        modal: !modal || (modal.width <= innerWidth && modal.height <= innerHeight),
        short: [
          ...document.querySelectorAll(
            '.studio uni-button,.e-modal uni-button,.library-bar uni-button',
          ),
        ]
          .filter((b) => b.offsetHeight < 42)
          .map((b) => b.className),
        wide: [
          ...document.querySelectorAll(
            '.studio uni-button,.e-modal uni-button,.library-bar uni-button',
          ),
        ]
          .filter((b) => b.scrollWidth > b.offsetWidth + 1)
          .map((b) => b.className),
      }
    })
    assert.deepEqual(
      state,
      { overflow: 0, nav: true, modal: true, short: [], wide: [] },
      `${label} ${width} ${JSON.stringify(state)}`,
    )
    await shot(p, label)
  }
  await p.setViewportSize({ width: 390, height: 844 })
}
const launch = async (t) => {
  const { page: p, pagesGuest } = await launchApp(t, { width: 390, height: 844 })
  assert.equal(await p.locator('.fixture-bar').count(), fixture ? 1 : 0)
  if (pagesGuest) assert.ok(!fixture)
  return p
}
const read = async (p, owner = 'guest') =>
  p.evaluate(
    ([prefix, owner]) =>
      JSON.parse(
        localStorage.getItem(
          `${prefix}:v020:${owner === 'guest' ? 'guest-workspace' : `workspace:${owner}`}:v1`,
        ),
      )?.data,
    [fixture ? 'foodday:fixture' : 'foodday', owner],
  )
test('E 游客收藏页和多个独立草稿、单菜覆盖与人数决策', async (t) => {
  const p = await launch(t)
  await nav(p, '菜谱')
  assert.equal(await p.locator('.create-private').count(), 0)
  const target = card(p, '番茄炒蛋')
  await target.locator('.favorite-button').click()
  await target.locator('.menu-action').click()
  await p.locator('.my-favorites').click()
  await target.waitFor()
  assert.equal(await p.locator('.recipe-card-v020').count(), 1)
  if (!fixture) await check(p, '收藏')
  await target.locator('.favorite-button').click()
  await p.locator('.empty').waitFor()
  await nav(p, '采购')
  await p.locator('.adjust').click()
  await p.locator('.override-list .e-options').getByText('鸡蛋', { exact: true }).click()
  await input(p, 'override-amount', '')
  await btn(p, '保存用量')
  await p.locator('.invalid').waitFor()
  await input(p, 'override-amount', '2.5')
  await btn(p, '保存用量')
  await p.locator('.override-edit').waitFor({ state: 'hidden' })
  assert.equal((await read(p)).drafts[0].items[0].overrides.egg.quantity, 2.5)
  assert.match(
    await p.locator('.shop-item').filter({ hasText: '鸡蛋' }).innerText(),
    /需求 2\.5 个/,
  )
  await btn(p, '大份')
  const first = await read(p)
  assert.equal(first.drafts[0].items[0].amounts[1].cooking, 2.5)
  if (!fixture) await check(p, '手动用量', '.draft-dish')
  await p.locator('.edit-draft').click()
  await input(p, 'draft-people', '4')
  await p.locator('.save-draft').click()
  await modal(p, '保留手动用量')
  assert.equal((await read(p)).drafts[0].items[0].amounts[1].cooking, 2.5)
  await p.locator('.new-draft').click()
  await p.locator('.save-draft').click()
  await p.locator('.invalid').waitFor()
  await input(p, 'draft-name', '周末早饭')
  await btn(p, '早餐')
  await btn(p, '偏小 × 0.8')
  if (!fixture) await check(p, '菜单编辑')
  await p.locator('.save-draft').click()
  await p.locator('.empty').waitFor()
  await p.locator('.pick-more').click()
  await p.locator('.library-bar uni-button').first().click()
  await target.locator('.menu-action').click()
  await p.reload()
  await nav(p, '采购')
  assert.match(await p.locator('.current-draft').innerText(), /周末早饭/)
  assert.equal(await p.locator('.menu-row').count(), 1)
  const saved = await read(p)
  assert.equal(saved.drafts.length, 2)
  assert.equal(saved.drafts[1].mealType, 'breakfast')
  assert.equal(saved.drafts[1].items[0].amounts[1].cooking, 2.4)
  await p.locator('.draft-tile').first().click()
  await p.locator('.edit-draft').click()
  await input(p, 'draft-people', '3')
  await p.locator('.save-draft').click()
  await modal(p, '重置并重算')
  assert.equal((await read(p)).drafts[0].items[0].amounts[1].cooking, 5.625)
  if (!fixture) await check(p, '多菜单')
  await p.locator('.delete-draft').click()
  if (!fixture) await check(p, '删除确认')
  await modal(p, '取消')
  assert.equal(await p.locator('.draft-tile').count(), 2)
  await p.locator('.delete-draft').click()
  await modal(p, '确认删除整份菜单')
  await p.reload()
  await nav(p, '采购')
  assert.equal(await p.locator('.draft-tile').count(), 1)
  assert.match(await p.locator('.current-draft').innerText(), /周末早饭/)
})
if (fixture) {
  test('E 隔离测试空间创建、排序、丢弃、编辑及引用删除', async (t) => {
    const p = await launch(t)
    await profile(p, '测试 A')
    await p.locator('.create-private').click()
    await p.locator('.save-recipe').click()
    await p.locator('.invalid').waitFor()
    await input(p, 'edit-name', '小葱拌豆腐')
    await input(p, 'edit-minutes', '10')
    await input(p, 'edit-tags', '清淡、家常')
    await input(p, 'food-name', '豆腐')
    await input(p, 'food-amount', '300')
    await p.locator('.add-food').click()
    const second = p.locator('.food-field').nth(1)
    await input(second, 'food-name', '葱')
    await input(second, 'food-amount', '10')
    await second.locator('uni-switch').click()
    await btn(second, '上移')
    await p.locator('.step-field textarea').first().fill('将豆腐切块，葱切末。')
    await p.locator('.add-step').click()
    await p.locator('.step-field textarea').nth(1).fill('把葱末拌入豆腐。')
    await btn(p.locator('.step-field').nth(1), '上移')
    await btn(p.locator('.step-field').first(), '下移')
    await nav(p, '采购')
    await modal(p, '取消')
    await p.locator('.save-recipe').click()
    const target = card(p, '小葱拌豆腐')
    await target.waitFor()
    const data = await read(p, '测试 A')
    assert.equal(data.recipes[0].ingredients[0].name, '葱')
    assert.equal(data.recipes[0].ingredients[0].isSeasoning, true)
    assert.equal(data.recipes[0].steps[0], '将豆腐切块，葱切末。')
    await target.locator('.menu-action').click()
    await target.locator('.favorite-button').click()
    await target.locator('.recipe-name-button').click()
    await p.locator('.edit-private').click()
    await input(p, 'edit-name', '新拌豆腐')
    await p.locator('.save-recipe').click()
    assert.equal((await read(p, '测试 A')).recipes[0].id, data.recipes[0].id)
    await profile(p, '测试 B')
    await p.locator('.my-private').click()
    await p.locator('.empty').waitFor()
    await nav(p, '采购')
    await p.locator('.empty').waitFor()
    await profile(p, '游客')
    assert.equal(await p.locator('.my-private').count(), 0)
    await profile(p, '测试 A')
    await p.reload()
    await nav(p, '菜谱')
    await p.locator('.my-private').click()
    await card(p, '新拌豆腐').locator('.recipe-name-button').click()
    await p.locator('.delete-private').click()
    await p.getByText('已加入 1 份菜单', { exact: false }).waitFor()
    await check(p, '引用删除')
    await modal(p, '确认删除')
    await nav(p, '采购')
    const tofu = p.locator('.shop-item').filter({ hasText: '豆腐' })
    await tofu.locator('.shop-open').click()
    assert.match(await tofu.innerText(), /小葱拌豆腐/)
    assert.match(await tofu.innerText(), /300 g/)
    await p.locator('.menu-row-name').click()
    assert.equal(await p.locator('.detail-title').innerText(), '小葱拌豆腐')
    assert.equal((await read(p, '测试 A')).favorites.length, 0)
    assert.equal(await read(p), undefined)
  })
  test('E 公共菜谱复制、未保存离开及动态表单七视口', async (t) => {
    const p = await launch(t)
    await profile(p, '测试 A')
    const target = card(p, '番茄炒蛋')
    await target.locator('.recipe-name-button').click()
    await p.locator('.detail-actions .light-button').click()
    await input(p, 'edit-name', '妈妈的番茄炒蛋')
    await check(p, '私人编辑')
    await check(p, '步骤排序', '.step-field')
    await check(p, '食材编辑', '.food-field')
    await p.locator('.save-recipe').click()
    await card(p, '妈妈的番茄炒蛋').waitFor()
    const saved = await read(p, '测试 A')
    assert.equal(saved.recipes[0].sourceRecipeId, 'recipe-016')
    assert.notEqual(saved.recipes[0].id, 'recipe-016')
    await p.locator('.create-private').click()
    await input(p, 'edit-name', '未保存')
    await nav(p, '首页')
    await modal(p, '放弃修改')
    assert.equal((await read(p, '测试 A')).recipes.length, 1)
  })
  test('E 收藏差异预览及三种显式选择', async (t) => {
    const p = await launch(t)
    await nav(p, '菜谱')
    await card(p, '番茄炒蛋').locator('.favorite-button').click()
    await profile(p, '测试 A')
    await p.locator('.transfer-panel').waitFor()
    assert.equal(await read(p, '测试 A'), undefined)
    await modal(p, '暂不处理')
    await card(p, '红烧排骨').locator('.favorite-button').click()
    await profile(p, '游客')
    await profile(p, '测试 A')
    await p.locator('.transfer-panel').waitFor()
    await check(p, '收藏差异')
    await modal(p, '保留账号收藏')
    await modal(p, '确认选择')
    assert.deepEqual((await read(p, '测试 A')).favorites, ['recipe-002'])
    await p.reload()
    await modal(p, '合并收藏')
    await modal(p, '确认选择')
    assert.equal((await read(p, '测试 A')).favorites.length, 2)
    await p.reload()
    await modal(p, '使用本机收藏替换账号收藏')
    await p.getByText('移除账号独有 1 道', { exact: false }).waitFor()
    await modal(p, '确认选择')
    assert.deepEqual((await read(p, '测试 A')).favorites, ['recipe-016'])
    assert.deepEqual((await read(p)).favorites, ['recipe-016'])
  })
}
test('E 旧窗口写入冲突保留新数据，异常归属阻断写入', async (t) => {
  const p = await launch(t)
  await nav(p, '菜谱')
  await card(p, '番茄炒蛋').locator('.favorite-button').click()
  const key = `${fixture ? 'foodday:fixture' : 'foodday'}:v020:guest-workspace:v1`
  await p.evaluate((key) => {
    const v = JSON.parse(localStorage.getItem(key))
    v.data.revision++
    v.data.favorites = []
    localStorage.setItem(key, JSON.stringify(v))
  }, key)
  await card(p, '红烧肉').locator('.favorite-button').click()
  await p.getByText('其他窗口更新', { exact: false }).waitFor()
  assert.deepEqual((await read(p)).favorites, [])
  await p.evaluate((key) => {
    const v = JSON.parse(localStorage.getItem(key))
    v.data.ownerId = 'foreign'
    localStorage.setItem(key, JSON.stringify(v))
  }, key)
  await p.reload()
  await nav(p, '菜谱')
  await p.getByText('已停止写入', { exact: false }).waitFor()
  await card(p, '番茄炒蛋').locator('.menu-action').click()
  assert.equal((await read(p)).ownerId, 'foreign')
})
test('E 菜单长名称、错误反馈和未保存离开', async (t) => {
  const p = await launch(t)
  await nav(p, '采购')
  await p.locator('.edit-draft').click()
  await input(p, 'draft-name', '周末'.repeat(35))
  await input(p, 'draft-people', '100')
  await p.locator('.save-draft').click()
  await p.locator('.invalid').waitFor()
  await nav(p, '菜谱')
  await modal(p, '取消')
  await input(p, 'draft-people', '6')
  await p.locator('.save-draft').click()
  await p.locator('.current-draft').waitFor()
  await check(p, '长菜单')
  await p.locator('.delete-draft').click()
  await modal(p, '确认删除整份菜单')
  assert.equal((await read(p)).drafts.length, 1)
  await p.locator('.empty').waitFor()
})

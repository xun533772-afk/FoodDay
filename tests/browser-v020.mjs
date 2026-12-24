import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launchApp } from './browser-app.mjs'
const prefix = process.env.FOODDAY_FIXTURE === '1' ? 'foodday:fixture' : 'foodday'
const guestKey = `${prefix}:v020:guest-workspace:v1`
const legacyKey = `${prefix}:v010:guest-menu:v1`
const output = '本地支持资料/产品截图/V0.2.0/阶段D'
const nav = (page, name) => page.locator('.bottom-nav uni-button').filter({ hasText: name }).click()
const count = (p, n) =>
  p.waitForFunction(
    (expected) => document.querySelectorAll('.recipe-card-v020').length === expected,
    n,
  )
const openList = async (p) => {
  await nav(p, '菜谱')
  await count(p, 50)
}
const click = (p, text) => p.locator('.filters-panel uni-button').filter({ hasText: text }).click()
const card = (p, name) => p.locator('.recipe-card-v020').filter({ hasText: name })
test('T05/06 菜名、食材、别名、交集、分类、时间范围和无结果', async (t) => {
  const { page: p } = await launchApp(t, { width: 390, height: 844 })
  await openList(p)
  const input = p.locator('.search input')
  for (const [q, n] of [
    ['宫保鸡丁', 1],
    ['番茄', 4],
    ['西红柿', 4],
    ['不存在的菜名'.repeat(10), 0],
    ['', 50],
  ]) {
    await input.fill(q)
    await count(p, n)
    if (n === 0) await p.locator('.empty').waitFor()
  }
  await click(p, '快手')
  await click(p, '减脂')
  await count(p, 12)
  for (const c of await p.locator('.recipe-card-v020').all()) {
    const tags = await c.locator('.tag-pill').allTextContents()
    assert.ok(tags.includes('减脂') && tags.includes('快手'))
  }
  await click(p, '汤')
  await count(p, 1)
  await card(p, '菌菇汤').waitFor()
  await p.locator('.clear-filter').click()
  await count(p, 50)
  await click(p, '更多筛选')
  await click(p, '家常')
  await click(p, '清淡')
  const fields = p.locator('.minutes-field input')
  await fields.first().fill('15')
  await fields.last().fill('15')
  await count(p, 2)
  assert.deepEqual(await p.locator('.recipe-name').allTextContents(), ['番茄炒蛋', '番茄蛋汤'])
  await fields.first().fill('20')
  await p.locator('.invalid').waitFor()
  await count(p, 0)
  await p.locator('.clear-filter').click()
  await count(p, 50)
  await input.fill('宫保鸡丁')
  await count(p, 1)
  await p.locator('.text-button').click()
  await p.locator('.menu-action-selected').waitFor()
  await p.locator('.text-button').click()
  await p.getByText('没有可再加入', { exact: false }).waitFor({ state: 'attached' })
})
test('T06/08–11 收藏、份量、采购、菜单刷新和复制入口', async (t) => {
  const { page: p } = await launchApp(t, { width: 390, height: 844 })
  await openList(p)
  const target = card(p, '番茄炒蛋')
  await target.locator('.favorite-button').click()
  await click(p, '收藏')
  await count(p, 1)
  await target.locator('.recipe-name-button').click()
  await p.locator('.detail-title').waitFor()
  await p.getByText('暂无可靠营养数据', { exact: false }).waitFor()
  assert.doesNotMatch(await p.locator('.nutrition-note').innerText(), /kcal/)
  assert.equal(await p.locator('.step-row').count(), 3)
  const people = p.locator('.detail-control input')
  for (const bad of ['', '0', '100']) {
    await people.fill(bad)
    await p.locator('.invalid').waitFor()
    assert.equal(await p.locator('.ingredient-line').count(), 0)
  }
  await people.fill('1')
  const egg = p.locator('.ingredient-line').filter({ hasText: '鸡蛋' })
  await egg.getByText('1.5 个', { exact: true }).waitFor()
  await egg.getByText('2 个', { exact: true }).waitFor()
  await p.locator('.detail-actions .primary').click()
  const savedEgg = await p.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key)).data.drafts[0].items[0].amounts.find(
        (i) => i.ingredientId === 'egg',
      ),
    guestKey,
  )
  assert.deepEqual(savedEgg, { ingredientId: 'egg', unit: '个', cooking: 1.5, purchase: 2 })
  if (process.env.FOODDAY_CAPTURE_D === '1') {
    await mkdir(output, { recursive: true })
    await p.locator('.action-message').waitFor({ state: 'hidden' })
    await egg.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: `${output}/一人份-390x844.png` })
  }
  await people.fill('4')
  await p.getByText('700 g', { exact: true }).first().waitFor()
  await p.getByText('偏大', { exact: true }).click()
  await p.getByText('大份', { exact: true }).click()
  await p.getByText('1050 g', { exact: true }).first().waitFor()
  await p.locator('.detail-favorite').click()
  await p.locator('.detail-favorite').click()
  await p.locator('.detail-actions .primary').click()
  await p.getByText('更新菜单份量', { exact: true }).click()
  await p.locator('.detail-actions .light-button').click()
  await p.getByText('复制和私人菜谱编辑', { exact: false }).waitFor()
  await p.reload()
  await openList(p)
  await click(p, '收藏')
  await count(p, 1)
  await target.waitFor()
  const updated = await p.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)).data.drafts[0].items,
    guestKey,
  )
  assert.equal(updated.length, 1)
  assert.equal(updated[0].amounts.find((i) => i.ingredientId === 'egg').cooking, 9)
  await nav(p, '采购')
  await p.locator('.menu-row-name').click()
  await p.getByText('1050 g', { exact: true }).first().waitFor()
  await nav(p, '采购')
  await p.locator('.remove').click()
  await p.locator('.e-modal').getByText('确认移除', { exact: true }).click()
  await p.locator('.empty').waitFor()
})
test('T08 旧菜单重复 ID、未识别 ID 和本机偏好原样保留', async (t) => {
  const { page: p } = await launchApp(t)
  await p.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ type: 'object', data: [1, 16, 16, 999] }))
  }, legacyKey)
  await p.reload()
  await nav(p, '采购')
  await p.locator('.menu-row').nth(1).waitFor()
  assert.equal(await p.locator('.menu-row').count(), 2)
  await p.locator('.remove').first().click()
  await p.locator('.e-modal').getByText('确认移除', { exact: true }).click()
  await p.reload()
  await nav(p, '采购')
  await p.locator('.menu-row-name').waitFor()
  assert.equal(await p.locator('.menu-row-name').innerText(), '番茄炒蛋')
  assert.match(await p.evaluate((key) => localStorage.getItem(key), legacyKey), /999/)
})
test('T05/06 七视口列表和详情样式、封面、导航、缓存及离线刷新', async (t) => {
  const { page: p, pagesGuest } = await launchApp(t)
  await openList(p)
  await p.waitForFunction(
    () =>
      [...document.querySelectorAll('.recipe-cover img')].filter((img) => img.naturalWidth > 0)
        .length === 50,
  )
  const capture = process.env.FOODDAY_CAPTURE_D === '1'
  if (capture) await mkdir(output, { recursive: true })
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
    await p.evaluate(() => window.scrollTo(0, 0))
    for (const mode of ['列表', '详情']) {
      if (mode === '详情') {
        await card(p, '番茄炒蛋').locator('.recipe-cover-button').click()
        await p.waitForFunction(
          () =>
            window.scrollY === 0 && document.querySelector('.detail-cover img')?.naturalWidth > 0,
        )
      } else
        await p.waitForFunction(
          () =>
            window.scrollY === 0 && document.querySelector('.recipe-cover img')?.naturalWidth > 0,
        )
      const state = await p.evaluate(() => {
        const one = (sel) => document.querySelector(sel)
        const nav = one('.bottom-nav').getBoundingClientRect()
        const grid = one('.recipe-grid,.detail-sections')
        const style = getComputedStyle(one('.menu-action,.detail-actions .primary'))
        return {
          cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
          overflow: document.documentElement.scrollWidth - innerWidth,
          covered:
            innerWidth >= 1024
              ? nav.right > grid.getBoundingClientRect().left
              : Math.abs(nav.bottom - innerHeight) > 1,
          buttons: one('.bottom-nav').children.length,
          bg: style.backgroundColor,
          ink: style.color,
          small: [...document.querySelectorAll('.recipe-page uni-button')]
            .filter((b) => b.offsetHeight < 42)
            .map((b) => b.className),
        }
      })
      assert.equal(
        state.cols,
        mode === '列表' ? (width < 720 ? 2 : width < 1500 ? 3 : 4) : width < 720 ? 1 : 2,
      )
      assert.ok(state.overflow <= 0 && !state.covered, JSON.stringify(state))
      assert.equal(state.buttons, 5)
      assert.equal(state.bg, 'rgb(54, 88, 67)')
      assert.equal(state.ink, 'rgb(255, 255, 255)')
      assert.deepEqual(state.small, [])
      if (capture) await p.screenshot({ path: `${output}/${mode}-${width}x${height}.png` })
    }
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    if (width < 1024)
      assert.ok(
        await p.evaluate(
          () =>
            document.querySelector('.detail-actions').getBoundingClientRect().bottom <=
            document.querySelector('.bottom-nav').getBoundingClientRect().top,
        ),
      )
    if (capture && [390, 1440].includes(width))
      await p.screenshot({ path: `${output}/用量-${width}x${height}.png` })
    await p.locator('.back-button').click()
    await count(p, 50)
    await p.waitForFunction(() => window.scrollY > 0)
  }
  await p.waitForFunction(() => navigator.serviceWorker.controller)
  const cache = await p.evaluate(async () => ({
    scope: (await navigator.serviceWorker.ready).scope,
    keys: await caches.keys(),
  }))
  assert.equal(new URL(cache.scope).pathname, pagesGuest ? '/FoodDay/' : '/')
  assert.ok(cache.keys.some((k) => k.startsWith('foodday-v020-pages-')))
  console.log(cache.keys)
  await p.context().setOffline(true)
  await p.reload()
  await openList(p)
})

test('T05/06 浏览器禁止图片时显示列表和详情占位', async (t) => {
  const { page: p } = await launchApp(t, { width: 360, height: 800 }, { blockImages: true })
  await openList(p)
  await p.locator('.recipe-cover-fallback').first().waitFor()
  await p.locator('.recipe-cover-button').first().click()
  await p.locator('.detail-cover-fallback').waitFor()
  await p.locator('.detail-actions .primary').click()
  await p.getByText('已加入当前菜单', { exact: true }).waitFor()
})

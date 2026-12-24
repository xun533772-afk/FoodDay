import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launchApp } from './browser-app.mjs'
const fixture = process.env.FOODDAY_FIXTURE === '1'
const out = '本地支持资料/产品截图/V0.2.0/阶段F'
const nav = (p, label) => p.locator('.bottom-nav uni-button').filter({ hasText: label }).click()
const pick = (p, name) =>
  p.locator('.recipe-card-v020').filter({ hasText: name }).locator('.menu-action').click()
const start = async (t) => (await launchApp(t, { width: 390, height: 844 })).page
const eggLine = (p) => p.locator('.shop-item').filter({ hasText: '鸡蛋' })
async function audit(p, label, anchor) {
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
    const result = await p.evaluate((sel) => {
      document.querySelector(sel).scrollIntoView({ block: 'start' })
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect()
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        nav:
          innerWidth >= 1024
            ? nav.right <= document.querySelector('.page').getBoundingClientRect().left
            : Math.abs(nav.bottom - innerHeight) < 1,
        theme: getComputedStyle(document.querySelector('.app-shell'))
          .getPropertyValue('--fd-green')
          .trim(),
        bad: [...document.querySelectorAll('.shopping-list uni-button,.recommend-panel uni-button')]
          .filter(
            (b) => b.offsetHeight < 42 || b.scrollWidth > b.offsetWidth + 1 || b.offsetWidth < 42,
          )
          .map((b) => b.className),
        columns: document.querySelector('.shop-groups')
          ? getComputedStyle(document.querySelector('.shop-groups')).gridTemplateColumns.split(' ')
              .length
          : 0,
      }
    }, anchor)
    assert.deepEqual(
      result,
      {
        overflow: 0,
        nav: true,
        theme: '#365843',
        bad: [],
        columns: label.startsWith('推荐') ? 0 : width >= 1200 ? 2 : 1,
      },
      `${label}-${width} ${JSON.stringify(result)}`,
    )
    if (process.env.FOODDAY_CAPTURE_F === '1') {
      await mkdir(out, { recursive: true })
      await p.screenshot({
        path: `${out}/${fixture ? '隔离-' : ''}${label}-${width}x${height}.png`,
      })
    }
  }
  await p.setViewportSize({ width: 390, height: 844 })
}
test('F 两菜合计、来源、计划、勾选恢复、清单隔离和变化重算', async (t) => {
  const p = await start(t)
  await nav(p, '采购')
  assert.equal(await p.locator('.shop-line').count(), 0)
  await p.locator('.edit-draft').click()
  await p.locator('.draft-people input').fill('1')
  await p.locator('.save-draft').click()
  await nav(p, '菜谱')
  await pick(p, '番茄炒蛋')
  await pick(p, '番茄蛋汤')
  await nav(p, '采购')
  const egg = eggLine(p),
    tomato = p.locator('.shop-item').filter({ hasText: '番茄' }).first()
  assert.match(await tomato.innerText(), /300 g/)
  assert.match(await egg.innerText(), /建议 3 个/)
  assert.match(await egg.innerText(), /需求 2.5 个/)
  assert.equal(await p.locator('.stock-switch').count(), fixture ? 1 : 0)
  await tomato.locator('.shop-check').click()
  if (!fixture) await audit(p, '采购', '.current-draft')
  await egg.locator('.shop-open').click()
  assert.equal(await egg.locator('.source-line').count(), 2)
  assert.match(await egg.innerText(), /未进行库存抵扣/)
  if (fixture) {
    await p.locator('.stock-switch').click()
    assert.match(await egg.innerText(), /抵扣 1 个 · 缺口 1.5 个/)
    assert.match(await egg.innerText(), /建议 2 个/)
    assert.match(await tomato.innerText(), /抵扣 300 g · 缺口 0 g/)
    await p.getByText('库存单位不兼容', { exact: true }).waitFor()
    await audit(p, '测试库存', '.shop-summary')
    await p.locator('.stock-switch').click()
  } else await audit(p, '来源', '.shop-groups')
  await egg.locator('.plan-start').click()
  await egg.locator('input').fill('4')
  await egg.locator('.plan-save').click()
  await egg.locator('.shop-check').click()
  await p.locator('.regenerate').click()
  await p.reload()
  await nav(p, '采购')
  assert.equal(await p.locator('.shop-item.checked').count(), 2)
  assert.match(await egg.innerText(), /计划 4 个/)
  await p.evaluate(() => {
    navigator.clipboard.writeText = async (data) => {
      window.testCopy = data
    }
  })
  await p.getByText('复制全部项目', { exact: true }).click()
  assert.match(await p.evaluate(() => window.testCopy), /☑ 鸡蛋 4 个/)
  await p.getByText('仅复制未勾选', { exact: true }).click()
  assert.doesNotMatch(await p.evaluate(() => window.testCopy), /鸡蛋/)
  await p.locator('.clear-all').click()
  await p.locator('.e-modal').getByText('取消', { exact: true }).click()
  assert.equal(await p.locator('.shop-item.checked').count(), 2)
  await p.locator('.hide-checked').click()
  assert.equal(await egg.count(), 0)
  await p.getByText('复制全部项目', { exact: true }).click()
  assert.doesNotMatch(await p.evaluate(() => window.testCopy), /鸡蛋/)
  await p.locator('.hide-checked').click()
  await p.locator('.extra-start').click()
  await p.locator('.extra-save').click()
  await p.locator('.invalid').waitFor()
  await p.locator('.extra-name input').fill('另一份日常食材'.repeat(8))
  await p.locator('.extra-amount input').fill('10')
  await p.locator('.extra-save').click()
  await p.getByText('额外购买 · 1').waitFor()
  await p.locator('.new-draft').click()
  await p.locator('.draft-name input').fill('新菜单')
  await p.locator('.save-draft').click()
  await nav(p, '菜谱')
  await pick(p, '番茄炒蛋')
  await nav(p, '采购')
  assert.equal(await p.locator('.shop-item.checked').count(), 0)
  await p.locator('.draft-tile').first().click()
  assert.equal(await p.locator('.shop-item.checked').count(), 2)
  await p.locator('.draft-dish').first().getByText('大份', { exact: true }).click()
  assert.equal(await p.locator('.shop-item.checked').count(), 0)
  assert.match(await egg.innerText(), /需求 2.875 个/)
  assert.doesNotMatch(await egg.innerText(), /计划 4 个/)
  await p.locator('.draft-dish .remove').first().click()
  await p.locator('.e-modal').getByText('确认移除', { exact: true }).click()
  await p.locator('.draft-dish .remove').click()
  await p.locator('.e-modal').getByText('确认移除', { exact: true }).click()
  await p.locator('.empty').waitFor()
  assert.equal(await p.locator('.shop-item').count(), 1)
  assert.match(await p.locator('.shop-item').innerText(), /额外购买/)
})
test('F 清空采购项目需要确认并隐藏当前自动需求', async (t) => {
  const p = await start(t)
  await nav(p, '菜谱')
  await pick(p, '番茄炒蛋')
  await nav(p, '采购')
  assert.ok((await p.locator('.shop-item').count()) > 0)
  await p.locator('.clear-all').click()
  await p.locator('.e-modal').getByText('取消', { exact: true }).click()
  assert.ok((await p.locator('.shop-item').count()) > 0)
  await p.locator('.clear-all').click()
  await p.locator('.e-modal').getByText('确认清空', { exact: true }).click()
  assert.equal(await p.locator('.shop-item').count(), 0)
})
test('F 推荐多标签交集、换一换、详情与加入、无候选不放宽', async (t) => {
  const p = await start(t)
  await nav(p, '菜谱')
  const filter = (label) =>
    p.locator('.filters-panel uni-button').filter({ hasText: label }).click()
  await filter('快手')
  await filter('减脂')
  await p.locator('.suggest-start').click()
  const title = p.locator('.suggest-name'),
    first = await title.innerText()
  assert.match(await p.locator('.suggest-card').innerText(), /减脂/)
  if (!fixture) await audit(p, '推荐首次', '.filters-panel')
  await p.locator('.shuffle').click()
  const next = await title.innerText()
  assert.notEqual(next, first)
  assert.equal(await p.locator('.shortcuts .chosen').count(), 2)
  if (!fixture) await audit(p, '推荐换一道', '.filters-panel')
  await p.locator('.suggest-detail').click()
  assert.equal(await p.locator('.detail-title').innerText(), next)
  await p.locator('.back-button').click()
  assert.equal(await title.innerText(), next)
  await p.locator('.suggest-add').click()
  assert.notEqual(await title.innerText(), next)
  await p.locator('.search input').fill(next)
  await p.locator('.no-suggestion').filter({ hasText: '已加入' }).waitFor()
  await p.locator('.search input').fill('未匹配'.repeat(15))
  await p.locator('.no-suggestion').filter({ hasText: '调整' }).waitFor()
  await p.locator('.search input').fill('')
  await filter('汤')
  await filter('更多筛选')
  await p.locator('.minutes-field input').last().fill('1')
  await p.locator('.no-suggestion').waitFor()
  assert.equal(await p.locator('.shortcuts .chosen').count(), 3)
  await nav(p, '采购')
  assert.equal(await p.locator('.menu-row-name').innerText(), next)
})
if (fixture)
  test('F 清单勾选在游客、测试 A 与 B 隔离', async (t) => {
    const p = await start(t)
    for (const id of ['游客', '测试 A', '测试 B', '测试 A', '游客']) {
      await p.locator('.fixture-bar uni-button').filter({ hasText: id }).click()
      await nav(p, '采购')
      if (await p.locator('.empty').count()) {
        await nav(p, '菜谱')
        await pick(p, '番茄炒蛋')
        await nav(p, '采购')
        assert.equal(await p.locator('.shop-item.checked').count(), 0)
        if (id !== '游客') await eggLine(p).locator('.shop-check').click()
      }
      assert.equal(await p.locator('.shop-item.checked').count(), id === '游客' ? 0 : 1)
    }
  })

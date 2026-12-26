import { expect, test, type Page } from '@playwright/test'
import { roomWithWaitingPlayer, startGame } from './utils/rooms'

async function getScrollSize(page: Page): Promise<{ width: number, height: number }> {
  return page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight
  }))
}

test('game table asks visitors without a session to log in', async ({ page }) => {
  await page.goto('/game/demo')

  await expect(page.getByRole('heading', { name: '聖胡安' })).toBeVisible()
  const notice = page.getByLabel('牌局載入失敗')
  await expect(notice).toContainText('請先用 Discord 登入')
  await expect(notice.getByRole('link', { name: 'Discord 登入' })).toHaveAttribute('href', '/api/auth/discord/login')
  await expect(notice.getByRole('link', { name: '回到大廳' })).toHaveAttribute('href', '/lobby')
  await expect(page.getByLabel('遊戲桌面')).toHaveCount(0)
})

test('the game page has no brand link, so a player leaves only through the leave button', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  const brand = page.getByRole('link', { name: '聖胡安，回首頁' })
  await expect(brand).toBeVisible()

  await startGame(host, room, page)
  await expect(page.getByLabel('遊戲桌面')).toBeVisible()
  await expect(brand).toHaveCount(0)

  await page.getByRole('button', { name: '離開遊戲' }).click()
  await expect(page.getByRole('dialog', { name: '確認離開遊戲？' })).toBeVisible()
  await expect(page).toHaveURL(/\/game\//)
  await page.getByRole('button', { name: '確認離開' }).click()

  await expect(page).toHaveURL(/\/lobby$/)
  await expect(brand).toBeVisible()
})

test('the table fills a desktop window without scrolling', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  await startGame(host, room, page)
  const table = page.getByLabel('遊戲桌面')

  for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport)
    await expect(table).toBeVisible()

    expect(await getScrollSize(page)).toEqual(viewport)
    // Only a narrow margin is left between the table and the window edges.
    const box = (await table.boundingBox())!
    expect(box.x).toBeLessThanOrEqual(24)
    expect(box.x + box.width).toBeGreaterThanOrEqual(viewport.width - 24)
    expect(box.y + box.height).toBeGreaterThanOrEqual(viewport.height - 24)

    // Hovering an opponent expands their info, which must fit the window too.
    for (const seat of ['上方玩家區', '左側玩家區', '右側玩家區']) {
      await page.getByLabel(seat).hover()
      await expect(page.getByLabel(seat).getByText(/^Building/)).toBeVisible()
      expect(await getScrollSize(page), `hovering ${seat}`).toEqual(viewport)
    }
  }
})

test('the table never scrolls sideways at any width, even with the longest nicknames', async ({ browser }) => {
  // 20 characters is the nickname limit; one unbroken word is the hardest to fit.
  const longName = 'W'.repeat(20)
  const { host, room, page } = await roomWithWaitingPlayer(browser, 'private', [longName, longName, longName])
  await startGame(host, room, page)
  const table = page.getByLabel('遊戲桌面')
  await expect(table).toBeVisible()
  // The turn passes from the host to a long nickname, which then shows up in the guide.
  const hostPage = await host.newPage()
  await hostPage.goto(new URL(page.url()).pathname)
  await hostPage.getByRole('button', { name: /礦工/ }).click()
  await hostPage.getByRole('button', { name: '確定' }).click()
  const guide = page.getByLabel('遊戲指引')
  await expect(guide).toContainText(longName)
  // Headless Chromium hides scrollbars; reserve the width a classic one takes from the page.
  const scrollbarWidth = 17
  await page.addStyleTag({ content: `html { margin-right: ${scrollbarWidth}px }` })

  for (const width of [320, 390, 600, 765, 860, 861, 880, 900]) {
    await page.setViewportSize({ width, height: 800 })

    expect((await getScrollSize(page)).width, `page at ${width}px`).toBe(width)
    expect(await guide.evaluate(element => element.scrollWidth <= element.clientWidth), `guide at ${width}px`).toBe(true)
    // Long nicknames are cut to one line, so they take the same height as the host's short one.
    const lineHeight = (await page.getByLabel('右側玩家區').getByRole('paragraph').filter({ hasText: '房主' }).boundingBox())!.height
    for (const name of await table.getByRole('paragraph').filter({ hasText: longName }).all()) {
      expect((await name.boundingBox())!.height, `nickname at ${width}px`).toBe(lineHeight)
    }
    const tableBox = (await table.boundingBox())!
    const tableRight = tableBox.x + tableBox.width
    expect(tableRight, `table at ${width}px`).toBeLessThanOrEqual(width - scrollbarWidth)
    for (const area of ['上方玩家區', '左側玩家區', '右側玩家區', '中央公共區', '自己的玩家區']) {
      const box = (await page.getByLabel(area, { exact: true }).boundingBox())!
      expect(box.x + box.width, `${area} at ${width}px`).toBeLessThanOrEqual(tableRight)
    }
  }
})

test('hovering an opponent shows their info without moving the layout', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  await startGame(host, room, page)
  await expect(page.getByLabel('遊戲桌面')).toBeVisible()
  const areas = ['上方玩家區', '左側玩家區', '右側玩家區', '中央公共區', '自己的玩家區']
  const getLayout = () => Promise.all(areas.map(area => page.getByLabel(area, { exact: true }).boundingBox()))

  for (const width of [1280, 861, 765, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.mouse.move(0, 0)
    const layout = await getLayout()
    for (const area of areas.slice(0, 3)) {
      const seat = page.getByLabel(area)
      await expect(seat.getByText(/^Building/)).toBeHidden()
      // mouse.move, unlike hover(), never scrolls the page, which would shift every box.
      const box = (await seat.boundingBox())!
      await page.mouse.move(box.x + 30, box.y + 30)
      await expect(seat.getByText(/^Building/)).toBeVisible()
      expect(await getLayout(), `hovering ${area} at ${width}px`).toEqual(layout)
    }
  }
})

test('an opponent without any status has their name centered on the avatar', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  await startGame(host, room, page)
  const seat = page.getByLabel('上方玩家區')
  const name = (await seat.getByRole('paragraph').filter({ hasText: '阿三' }).boundingBox())!
  const avatar = (await seat.locator('.player-panel__avatar').boundingBox())!

  expect(Math.abs((name.y + name.height / 2) - (avatar.y + avatar.height / 2))).toBeLessThanOrEqual(1)
})

test('the table is a single column on a phone and every action can be reached', async ({ browser }) => {
  const { host, room, page: guestPage } = await roomWithWaitingPlayer(browser)
  await startGame(host, room, guestPage)
  // The host is the first governor, so their page opens with the role selection.
  const page = await host.newPage()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(new URL(guestPage.url()).pathname)
  await expect(page.getByRole('heading', { name: '選擇你的職業' })).toBeVisible()

  expect((await getScrollSize(page)).width).toBe(320)
  const areas = ['上方玩家區', '左側玩家區', '右側玩家區', '中央公共區', '遊戲指引', '自己的玩家區']
  let previousBottom = 0
  for (const area of areas) {
    const box = (await page.getByLabel(area, { exact: true }).boundingBox())!
    expect(box.y, `${area} is below the previous area`).toBeGreaterThanOrEqual(previousBottom)
    expect(box.x + box.width, `${area} fits the screen`).toBeLessThanOrEqual(320)
    previousBottom = box.y + box.height
  }

  // Real clicks: they fail when a button is covered or cannot be scrolled into view.
  await page.getByRole('button', { name: '隱藏' }).click()
  await page.getByRole('button', { name: '開啟操作面板' }).click()
  await page.getByRole('button', { name: 'always' }).click()
  await page.getByRole('button', { name: '關閉操作面板' }).click()
  await page.getByRole('button', { name: '離開遊戲' }).click()
  await page.getByRole('button', { name: '取消' }).click()
  expect((await getScrollSize(page)).width).toBe(320)

  await page.getByRole('button', { name: /^輪到你/ }).click()
  await page.getByRole('button', { name: /建築師/ }).click()
  await page.getByRole('button', { name: '確定' }).click()
  await expect(page.getByRole('button', { name: '放棄' })).toBeVisible()
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 568 })
    const cards = await page.getByRole('dialog').locator('.selector-card').all()
    expect(cards.length).toBeGreaterThan(0)
    for (const card of cards) {
      expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth), `card text at ${width}px`).toBe(true)
      // Wide enough for the longest word, "production", without breaking it.
      expect((await card.boundingBox())!.width).toBeGreaterThanOrEqual(110)
    }
  }
  await page.getByRole('button', { name: '放棄' }).click()
  await expect(page.getByRole('button', { name: '放棄' })).toHaveCount(0)
})

test('a lost connection covers the table until the player reconnects (#60)', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  await startGame(host, room, page)
  await expect(page.getByLabel('遊戲桌面')).toBeVisible()

  // Cut the socket only. The poll already waiting on the server still gets one answer, so let a
  // harmless room update use it up; the next poll fails and the page is disconnected.
  const disconnected = page.waitForEvent('requestfailed', request => request.url().includes('/socket.io/'))
  await page.route('**/socket.io/**', route => route.abort())
  await host.request.put(`/api/rooms/${room.roomId}/ready`, { data: { isReady: true } })
  await disconnected

  const overlay = page.getByRole('alertdialog', { name: '連線中斷' })
  await expect(overlay).toBeVisible()
  await expect(overlay).toContainText('正在嘗試重新連線，請稍候…')

  await page.unroute('**/socket.io/**')
  await overlay.getByRole('button', { name: '手動重連' }).click()

  await expect(overlay).toHaveCount(0, { timeout: 10000 })
  await expect(page.getByLabel('遊戲桌面')).toBeVisible()
})

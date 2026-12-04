import { expect, test, type Page } from '@playwright/test'

/** Resolves once Nuxt has mounted and finished hydrating the current page. */
async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as (Element & { __vue_app__?: { $nuxt?: { isHydrating?: boolean } } }) | null)?.__vue_app__
    return app?.$nuxt?.isHydrating === false
  })
}

test('brand in the header links back to the home page', async ({ page }) => {
  await page.goto('/login')

  const brand = page.getByRole('link', { name: '聖胡安，回首頁' })
  await expect(brand).toBeVisible()
  await brand.click()

  await expect(page).toHaveURL(/\/$/)
})

test('home sends guests to log in and logged-in players to the lobby', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '登入後進入大廳' }).click()
  await expect(page).toHaveURL(/\/login$/)

  // Log in once the page has hydrated: before that the server-rendered form has no handlers,
  // so a filled value and the submit are lost.
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('首頁測試')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)

  await page.goto('/')
  await page.getByRole('link', { name: '進入大廳', exact: true }).click()
  await expect(page).toHaveURL(/\/lobby$/)
})

test('color mode follows the system and can be switched from the header', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/dark/)

  await page.getByRole('button', { name: /light mode/i }).click()
  await expect(page.locator('html')).toHaveClass(/light/)
  await context.close()
})

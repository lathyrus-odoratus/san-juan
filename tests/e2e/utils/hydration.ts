import type { Page } from '@playwright/test'

/**
 * Resolves once Nuxt has mounted and finished hydrating the current page. Before that the
 * server-rendered form has no handlers, so a filled value and the submit are lost.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as (Element & { __vue_app__?: { $nuxt?: { isHydrating?: boolean } } }) | null)?.__vue_app__
    return app?.$nuxt?.isHydrating === false
  })
}

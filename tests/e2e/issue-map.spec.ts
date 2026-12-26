import { expect, test } from '@playwright/test'

// modules/issue-map serves docs/todo/issue-map.html; the page must load without a session.
test('issue map page is served from docs', async ({ request }) => {
  const response = await request.get('/issue-map.html')

  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('text/html')
  expect(await response.text()).toContain('<title>聖胡安 issue 地圖</title>')
})

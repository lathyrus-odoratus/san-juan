import { expect, test } from '@playwright/test'

// The Dockerfile HEALTHCHECK depends on this endpoint; if it breaks, every deploy rolls back.
test('health endpoint responds without a session', async ({ request }) => {
  const response = await request.get('/api/health')

  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
})

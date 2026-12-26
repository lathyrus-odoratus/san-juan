import { expect, test } from '@playwright/test'

// The real Nuxt routes; a successful exchange needs Discord and is covered with a mock in
// tests/unit/server/discord-login.test.ts.
test('Discord login sends the visitor to Discord with a state', async ({ request }) => {
  const response = await request.get('/api/auth/discord/login', { maxRedirects: 0 })

  expect(response.status()).toBe(302)
  const authorizeUrl = new URL(response.headers().location ?? '')
  expect(authorizeUrl.host).toBe('discord.com')
  expect(authorizeUrl.searchParams.get('state')).toBeTruthy()
  expect(response.headers()['set-cookie']).toContain('sj_discord_oauth_state=')
})

test('a Discord callback whose state does not match creates no session', async ({ request }) => {
  await request.get('/api/auth/discord/login', { maxRedirects: 0 })

  const response = await request.get('/api/auth/discord/callback?code=any-code&state=forged-state', { maxRedirects: 0 })

  expect(response.status()).toBe(302)
  expect(response.headers().location).toBe('/login?error=AUTH_ERROR')
  expect((await request.get('/api/users/info')).status()).toBe(401)
})

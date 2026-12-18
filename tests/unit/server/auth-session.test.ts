// @vitest-environment node
import { createApp, createRouter, defineEventHandler, readBody, toWebHandler, useSession } from 'h3'
import type { SessionConfig } from 'h3'
import { describe, expect, it } from 'vitest'
import { readSessionProfile } from '~~/server/utils/authSession'
import type { PlayerProfile } from '~~/types/player'

const sessionConfig: SessionConfig = {
  password: 'test-only-session-secret-at-least-32-characters',
  name: 'sj_session',
  cookie: { sameSite: 'lax' }
}
const guest: PlayerProfile = { playerId: 'guest-1', provider: 'guest', username: '小明', avatar: null }

const handler = toWebHandler(createApp().use(createRouter()
  .post('/sign-in', defineEventHandler(async (event) => {
    const session = await useSession<PlayerProfile>(event, sessionConfig)
    await session.update(await readBody<PlayerProfile>(event))
    return { success: true }
  }))
  .get('/me', defineEventHandler(async event => ({ player: await readSessionProfile(event, sessionConfig) })))))

function get(path: string, cookie?: string): Promise<Response> {
  return handler(new Request(`http://localhost${path}`, { headers: cookie ? { cookie } : {} }))
}

async function signInCookie(): Promise<string> {
  const response = await handler(new Request('http://localhost/sign-in', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(guest)
  }))
  return response.headers.getSetCookie()[0]!.split(';')[0]!
}

describe('readSessionProfile', () => {
  it('reads the signed-in player and leaves the cookie alone', async () => {
    const response = await get('/me', await signInCookie())

    expect(await response.json()).toEqual({ player: guest })
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('sets no cookie for a signed-out request, so a late 401 cannot replace a new login', async () => {
    const response = await get('/me')

    expect(await response.json()).toEqual({ player: null })
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('treats a tampered cookie as signed out without replacing it', async () => {
    const cookie = await signInCookie()

    const response = await get('/me', `${cookie.slice(0, -4)}AAAA`)

    expect(await response.json()).toEqual({ player: null })
    expect(response.headers.getSetCookie()).toEqual([])
  })
})

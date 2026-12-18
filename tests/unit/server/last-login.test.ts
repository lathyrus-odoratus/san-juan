// @vitest-environment node
import { createApp, createRouter, defineEventHandler, getSession, readBody, toWebHandler, useSession } from 'h3'
import type { SessionConfig } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  forgetLastLogin,
  logoutKeepingLastLogin,
  readLastLogin,
  rememberLastLogin,
  resumeGuestSession,
  toLastLoginSummary
} from '~~/server/utils/lastLogin'
import type { PlayerProfile } from '~~/types/player'

const SECRET = 'test-only-session-secret-at-least-32-characters'

const guest: PlayerProfile = { playerId: 'guest-1', provider: 'guest', username: '小明', avatar: null }
const discordPlayer: PlayerProfile = { playerId: 'discord-1', provider: 'discord', username: 'tester', avatar: null }

/** Wires the last-login helpers to routes the way the auth API handlers use them. */
function createAuthHandler(secret: string): (request: Request) => Promise<Response> {
  const sessionConfig: SessionConfig = { password: secret, name: 'sj_session', cookie: { sameSite: 'lax' } }
  const router = createRouter()
    // What guest login and the Discord callback do once they have a profile.
    .post('/sign-in', defineEventHandler(async (event) => {
      const profile = await readBody<PlayerProfile>(event)
      const session = await useSession<PlayerProfile>(event, sessionConfig)
      await session.update(profile)
      await rememberLastLogin(event, profile, secret)
      return profile
    }))
    // A session from before sign-ins were remembered.
    .post('/sign-in-without-memory', defineEventHandler(async (event) => {
      const session = await useSession<PlayerProfile>(event, sessionConfig)
      await session.update(await readBody<PlayerProfile>(event))
      return { success: true }
    }))
    .post('/logout', defineEventHandler(async (event) => {
      await logoutKeepingLastLogin(event, sessionConfig)
      return { success: true }
    }))
    .get('/last-login', defineEventHandler(async event => ({
      lastLogin: toLastLoginSummary(await readLastLogin(event, secret))
    })))
    .delete('/last-login', defineEventHandler((event) => {
      forgetLastLogin(event)
      return { success: true }
    }))
    .post('/resume', defineEventHandler(event => resumeGuestSession(event, sessionConfig)))
    .get('/me', defineEventHandler(async (event) => {
      const session = await getSession<PlayerProfile>(event, sessionConfig)
      return { playerId: session.data.playerId ?? null }
    }))

  return toWebHandler(createApp().use(router))
}

/** A browser that keeps cookies between requests. */
function createBrowser(secret = SECRET) {
  const handler = createAuthHandler(secret)
  const cookies = new Map<string, string>()

  async function request(method: string, path: string, body?: unknown): Promise<Response> {
    const headers = new Headers()
    if (cookies.size > 0) {
      headers.set('cookie', [...cookies].map(([name, value]) => `${name}=${value}`).join('; '))
    }
    if (body !== undefined) {
      headers.set('content-type', 'application/json')
    }

    const response = await handler(new Request(`http://localhost${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    }))

    for (const setCookie of response.headers.getSetCookie()) {
      const [pair = '', ...attributes] = setCookie.split(';')
      const separator = pair.indexOf('=')
      const name = pair.slice(0, separator).trim()
      const value = pair.slice(separator + 1)
      const isExpired = value === '' || attributes.some(attribute => attribute.trim().toLowerCase() === 'max-age=0')
      if (isExpired) {
        cookies.delete(name)
      }
      else {
        cookies.set(name, value)
      }
    }
    return response
  }

  return { request, cookies }
}

describe('記住上次登入', () => {
  let browser: ReturnType<typeof createBrowser>

  beforeEach(() => {
    browser = createBrowser()
  })

  it('暱稱玩家登出後，可以同一個 playerId 繼續', async () => {
    await browser.request('POST', '/sign-in', guest)
    await browser.request('POST', '/logout')

    expect(await (await browser.request('GET', '/me')).json()).toEqual({ playerId: null })
    expect(await (await browser.request('GET', '/last-login')).json()).toEqual({
      lastLogin: { provider: 'guest', username: '小明' }
    })

    const resumed = await browser.request('POST', '/resume')

    expect(resumed.status).toBe(200)
    expect(await resumed.json()).toEqual(guest)
    expect(await (await browser.request('GET', '/me')).json()).toEqual({ playerId: 'guest-1' })
  })

  it('登入頁拿到的上次登入不含 playerId', async () => {
    await browser.request('POST', '/sign-in', guest)

    const body = await (await browser.request('GET', '/last-login')).text()

    expect(body).not.toContain('guest-1')
  })

  it('記住功能上線前就開始的 session，登出時也會記住', async () => {
    await browser.request('POST', '/sign-in-without-memory', guest)
    await browser.request('POST', '/logout')

    const resumed = await browser.request('POST', '/resume')

    expect(resumed.status).toBe(200)
    expect((await resumed.json()).playerId).toBe('guest-1')
  })

  it('沒有上次登入紀錄時不能繼續', async () => {
    const resumed = await browser.request('POST', '/resume')

    expect(resumed.status).toBe(404)
    expect((await resumed.json()).statusMessage).toBe('NO_LAST_LOGIN')
  })

  it('上次以 Discord 登入時，標示 Discord 但不能以暱稱繼續', async () => {
    await browser.request('POST', '/sign-in', discordPlayer)
    await browser.request('POST', '/logout')

    expect(await (await browser.request('GET', '/last-login')).json()).toEqual({
      lastLogin: { provider: 'discord', username: 'tester' }
    })
    expect((await browser.request('POST', '/resume')).status).toBe(404)
  })

  it('已用 Discord 登入時不能切換成暱稱身分', async () => {
    await browser.request('POST', '/sign-in', discordPlayer)

    const resumed = await browser.request('POST', '/resume')

    expect(resumed.status).toBe(409)
    expect((await resumed.json()).statusMessage).toBe('ALREADY_LOGGED_IN')
  })

  it('清除上次登入後不能再繼續', async () => {
    await browser.request('POST', '/sign-in', guest)
    await browser.request('POST', '/logout')
    await browser.request('DELETE', '/last-login')

    expect(await (await browser.request('GET', '/last-login')).json()).toEqual({ lastLogin: null })
    expect((await browser.request('POST', '/resume')).status).toBe(404)
  })

  it('竄改過的 cookie 視為沒有紀錄', async () => {
    await browser.request('POST', '/sign-in', guest)
    await browser.request('POST', '/logout')
    const sealed = browser.cookies.get('sj_last_login') ?? ''
    browser.cookies.set('sj_last_login', `${sealed.slice(0, -4)}AAAA`)

    expect(await (await browser.request('GET', '/last-login')).json()).toEqual({ lastLogin: null })
    expect((await browser.request('POST', '/resume')).status).toBe(404)
  })

  it('用其他密鑰加密的 cookie 視為沒有紀錄', async () => {
    const other = createBrowser('another-secret-that-is-also-32-characters')
    await other.request('POST', '/sign-in', guest)
    browser.cookies.set('sj_last_login', other.cookies.get('sj_last_login') ?? '')

    expect(await (await browser.request('GET', '/last-login')).json()).toEqual({ lastLogin: null })
  })
})

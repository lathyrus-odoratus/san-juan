// @vitest-environment node
import { createApp, createRouter, defineEventHandler, getSession, sendRedirect, toWebHandler } from 'h3'
import type { SessionConfig } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { completeDiscordLogin, OAUTH_STATE_COOKIE, startDiscordLogin } from '~~/server/utils/discordLogin'
import type { PlayerProfile } from '~~/types/player'

const SECRET = 'test-only-session-secret-at-least-32-characters'
const sessionConfig: SessionConfig = { password: SECRET, name: 'sj_session', cookie: { sameSite: 'lax' } }
const discordPlayer: PlayerProfile = { playerId: 'discord-1', provider: 'discord', username: 'tester', avatar: null }

/**
 * The Discord login routes wired the way the API handlers wire them, with Discord's API
 * replaced by `exchangeCode`, plus a cookie jar so requests behave like one browser.
 */
function createBrowser(exchangeCode: (code: string) => Promise<PlayerProfile>) {
  const router = createRouter()
    .get('/api/auth/discord/login', defineEventHandler(event => sendRedirect(event, startDiscordLogin(event, {
      clientId: 'test-client-id',
      redirectUri: 'http://localhost/api/auth/discord/callback'
    }))))
    .get('/api/auth/discord/callback', defineEventHandler(async event =>
      sendRedirect(event, await completeDiscordLogin(event, { exchangeCode, sessionConfig }))))
    .get('/me', defineEventHandler(async (event) => {
      const session = await getSession<PlayerProfile>(event, sessionConfig)
      return { playerId: session.data.playerId ?? null }
    }))
  const handler = toWebHandler(createApp().use(router))
  const cookies = new Map<string, string>()

  async function get(path: string): Promise<Response> {
    const headers = new Headers()
    if (cookies.size > 0) {
      headers.set('cookie', [...cookies].map(([name, value]) => `${name}=${value}`).join('; '))
    }

    const response = await handler(new Request(`http://localhost${path}`, { headers }))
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

  /** Starts a sign-in and returns the `state` the authorize URL sends to Discord. */
  async function startLogin(): Promise<string> {
    const response = await get('/api/auth/discord/login')
    return new URL(response.headers.get('location') ?? '').searchParams.get('state') ?? ''
  }

  async function signedInPlayerId(): Promise<string | null> {
    return (await (await get('/me')).json() as { playerId: string | null }).playerId
  }

  return { get, startLogin, signedInPlayerId, cookies }
}

describe('Discord login', () => {
  const exchangeCode = vi.fn<(code: string) => Promise<PlayerProfile>>()

  beforeEach(() => {
    exchangeCode.mockReset()
    exchangeCode.mockResolvedValue(discordPlayer)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('sends the visitor to Discord with a state that it also keeps in a cookie', async () => {
    const browser = createBrowser(exchangeCode)
    const response = await browser.get('/api/auth/discord/login')
    const authorizeUrl = new URL(response.headers.get('location') ?? '')

    expect(authorizeUrl.origin + authorizeUrl.pathname).toBe('https://discord.com/api/oauth2/authorize')
    expect(authorizeUrl.searchParams.get('scope')).toBe('identify')
    expect(authorizeUrl.searchParams.get('state')).toBeTruthy()
    expect(browser.cookies.get(OAUTH_STATE_COOKIE)).toBe(authorizeUrl.searchParams.get('state'))
  })

  it('creates the session and goes to the lobby when Discord accepts the code', async () => {
    const browser = createBrowser(exchangeCode)
    const state = await browser.startLogin()

    const response = await browser.get(`/api/auth/discord/callback?code=valid-code&state=${state}`)

    expect(response.headers.get('location')).toBe('/lobby')
    expect(exchangeCode).toHaveBeenCalledWith('valid-code')
    expect(await browser.signedInPlayerId()).toBe('discord-1')
  })

  it('creates no session and goes back to the login page when the token exchange fails', async () => {
    exchangeCode.mockRejectedValue(new Error('invalid_grant'))
    const browser = createBrowser(exchangeCode)
    const state = await browser.startLogin()

    const response = await browser.get(`/api/auth/discord/callback?code=bad-code&state=${state}`)

    expect(response.headers.get('location')).toBe('/login?error=AUTH_ERROR')
    expect(await browser.signedInPlayerId()).toBeNull()
  })

  it('creates no session and never calls Discord when the state does not match', async () => {
    const browser = createBrowser(exchangeCode)
    await browser.startLogin()

    const response = await browser.get('/api/auth/discord/callback?code=valid-code&state=forged-state')

    expect(response.headers.get('location')).toBe('/login?error=AUTH_ERROR')
    expect(exchangeCode).not.toHaveBeenCalled()
    expect(await browser.signedInPlayerId()).toBeNull()
  })

  it('rejects a callback that did not start from this browser\'s login', async () => {
    const browser = createBrowser(exchangeCode)

    const response = await browser.get('/api/auth/discord/callback?code=valid-code&state=some-state')

    expect(response.headers.get('location')).toBe('/login?error=AUTH_ERROR')
    expect(exchangeCode).not.toHaveBeenCalled()
  })

  it('accepts each state only once', async () => {
    const browser = createBrowser(exchangeCode)
    const state = await browser.startLogin()
    await browser.get(`/api/auth/discord/callback?code=valid-code&state=${state}`)

    const replay = await browser.get(`/api/auth/discord/callback?code=valid-code&state=${state}`)

    expect(replay.headers.get('location')).toBe('/login?error=AUTH_ERROR')
    expect(exchangeCode).toHaveBeenCalledOnce()
  })
})

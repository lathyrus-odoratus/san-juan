import { deleteCookie, getCookie, getQuery, setCookie, useSession } from 'h3'
import type { H3Event, SessionConfig } from 'h3'
import type { PlayerProfile } from '~~/types/player'
import { rememberLastLogin } from '~~/server/utils/lastLogin'

/** Holds the `state` sent to Discord until the callback comes back; only the callback path reads it. */
export const OAUTH_STATE_COOKIE = 'sj_discord_oauth_state'
const OAUTH_STATE_MAX_AGE_SECONDS = 10 * 60
const CALLBACK_PATH = '/api/auth/discord/callback'
export const LOGIN_FAILED_PATH = '/login?error=AUTH_ERROR'
export const LOGIN_SUCCEEDED_PATH = '/lobby'

interface DiscordAuthorizeOptions {
  clientId: string
  redirectUri: string
}

/**
 * Starts a Discord sign-in: remembers a fresh random `state` in a cookie and builds the authorize URL
 * that carries it, so the callback can tell its own redirect from one another site started.
 *
 * @param event The login request.
 * @param options The app's Discord client id and callback URL.
 * @returns The Discord authorize URL to redirect to.
 */
export function startDiscordLogin(event: H3Event, options: DiscordAuthorizeOptions): string {
  const state = createState()
  setCookie(event, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    // Lax still sends the cookie on Discord's top-level redirect back to the callback.
    sameSite: 'lax',
    // Same as the session cookie; browsers still keep it on http://localhost.
    secure: true,
    path: CALLBACK_PATH,
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS
  })

  const params = new URLSearchParams({
    client_id: options.clientId,
    redirect_uri: options.redirectUri,
    response_type: 'code',
    scope: 'identify',
    state
  })
  return `https://discord.com/api/oauth2/authorize?${params.toString()}`
}

interface DiscordCallbackOptions {
  /** Trades the authorization code for the player's profile; Discord's API in production. */
  exchangeCode: (code: string) => Promise<PlayerProfile>
  sessionConfig: SessionConfig
}

/**
 * Finishes a Discord sign-in. The session is created only when the `state` matches the cookie
 * and Discord accepts the code; any failure leaves the visitor signed out.
 *
 * @param event The callback request from Discord.
 * @param options How to exchange the code and where the session lives.
 * @returns The page to redirect to: the lobby on success, the login page with `AUTH_ERROR` otherwise.
 */
export async function completeDiscordLogin(event: H3Event, options: DiscordCallbackOptions): Promise<string> {
  const query = getQuery(event)
  const expectedState = getCookie(event, OAUTH_STATE_COOKIE)
  // One state per sign-in attempt: it cannot be replayed whatever the outcome.
  deleteCookie(event, OAUTH_STATE_COOKIE, { path: CALLBACK_PATH })

  if (typeof query.code !== 'string' || !query.code) {
    return LOGIN_FAILED_PATH
  }

  if (!expectedState || typeof query.state !== 'string' || query.state !== expectedState) {
    console.error('[auth] discord callback state does not match the login request')
    return LOGIN_FAILED_PATH
  }

  try {
    const profile = await options.exchangeCode(query.code)
    const session = await useSession(event, options.sessionConfig)
    await session.update(profile)
    // Lets the login page mark Discord as the last used sign-in after logout.
    await rememberLastLogin(event, profile, options.sessionConfig.password)
    return LOGIN_SUCCEEDED_PATH
  }
  catch (error) {
    // Discord 回傳的失敗原因只有 server log 看得到，前端一律導回 AUTH_ERROR
    console.error('[auth] discord callback failed:', error)
    return LOGIN_FAILED_PATH
  }
}

function createState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Buffer.from(bytes).toString('base64url')
}

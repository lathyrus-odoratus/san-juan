import { ServerResponse } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { createEvent, getCookie, unsealSession } from 'h3'
import type { H3Event, SessionConfig } from 'h3'
import type { PlayerProfile } from '~~/types/player'

const SESSION_COOKIE_NAME = 'sj_session'

/**
 * 建立登入流程共用的 H3 session cookie 設定。
 *
 * @param event 用來讀取伺服器執行階段設定的 HTTP 請求事件。
 * @returns 讀寫 session 所需的密鑰、cookie 名稱與選項。
 */
export function getAuthSessionConfig(event: H3Event): SessionConfig {
  const config = useRuntimeConfig(event)
  return {
    password: config.sessionSecret,
    name: SESSION_COOKIE_NAME,
    cookie: { sameSite: 'lax' }
  }
}

/**
 * Read the signed-in player without touching the cookie. h3's getSession starts a new, empty
 * session and sets its cookie when the request has none, so a 401 answered after a login
 * response replaced the fresh login cookie and signed the player out again.
 *
 * @param event The request carrying the session cookie.
 * @param config The session settings; only the name and password are used.
 * @returns The player, or null when signed out or the cookie cannot be unsealed.
 */
export async function readSessionProfile(event: H3Event, config: SessionConfig): Promise<PlayerProfile | null> {
  const sealed = getCookie(event, config.name ?? SESSION_COOKIE_NAME)
  if (!sealed) {
    return null
  }

  try {
    const { data } = await unsealSession(event, config, sealed)
    return typeof data?.playerId === 'string' && data.playerId !== '' ? data as PlayerProfile : null
  }
  catch {
    return null
  }
}

export async function getAuthSession(event: H3Event): Promise<PlayerProfile | null> {
  return readSessionProfile(event, getAuthSessionConfig(event))
}

export async function requireAuthSession(event: H3Event): Promise<PlayerProfile> {
  const profile = await getAuthSession(event)
  if (!profile) {
    throw createError({ statusCode: 401, statusMessage: 'AUTH_ERROR' })
  }
  return profile
}

/**
 * Resolve the Discord identity from a raw request (Socket.io handshake).
 * Socket.io has no H3Event, so a throwaway event wraps the request cookies.
 */
export async function getAuthSessionFromRequest(request: IncomingMessage): Promise<PlayerProfile | null> {
  const config = useRuntimeConfig()
  const event = createEvent(request, new ServerResponse(request))
  return readSessionProfile(event, { password: config.sessionSecret, name: SESSION_COOKIE_NAME })
}

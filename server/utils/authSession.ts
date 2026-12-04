import { ServerResponse } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { createEvent, getSession } from 'h3'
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

export async function getAuthSession(event: H3Event): Promise<PlayerProfile | null> {
  const session = await getSession<PlayerProfile>(event, getAuthSessionConfig(event))
  return session.data?.playerId ? session.data : null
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
  const session = await getSession<PlayerProfile>(event, {
    password: config.sessionSecret,
    name: SESSION_COOKIE_NAME,
    cookie: { sameSite: 'lax' }
  })

  return session.data?.playerId ? session.data : null
}

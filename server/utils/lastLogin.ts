import { clearSession, createError, deleteCookie, getCookie, unsealSession, updateSession, useSession } from 'h3'
import type { H3Event, SessionConfig } from 'h3'
import type { LastLogin, LastLoginSummary, PlayerProfile } from '~~/types/player'
import { readSessionProfile } from '~~/server/utils/authSession'

const LAST_LOGIN_COOKIE_NAME = 'sj_last_login'
/** How long a browser remembers its last sign-in; every sign-in and logout renews it. */
const LAST_LOGIN_MAX_AGE_SECONDS = 60 * 60 * 24 * 30
const LAST_LOGIN_COOKIE = { path: '/', sameSite: 'lax', secure: true, httpOnly: true } as const

/**
 * The last sign-in is sealed with the session secret, so the browser can neither read
 * nor forge the playerId inside. Expiry sits on the cookie so each write renews it.
 */
function getLastLoginConfig(secret: string): SessionConfig {
  return {
    password: secret,
    name: LAST_LOGIN_COOKIE_NAME,
    cookie: { ...LAST_LOGIN_COOKIE, maxAge: LAST_LOGIN_MAX_AGE_SECONDS }
  }
}

function isLastLogin(value: unknown): value is LastLogin {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { playerId, provider, username } = value as Record<string, unknown>
  return typeof playerId === 'string' && playerId !== ''
    && (provider === 'discord' || provider === 'guest')
    && typeof username === 'string'
}

/**
 * Remember how this browser signed in, so the login page can offer it again after logout.
 *
 * @param event The request whose response carries the cookie.
 * @param login The signed-in player; only playerId, provider and username are kept.
 * @param secret The session secret that seals the cookie.
 */
export async function rememberLastLogin(event: H3Event, login: LastLogin, secret: string): Promise<void> {
  const lastLogin: LastLogin = { playerId: login.playerId, provider: login.provider, username: login.username }
  await updateSession<LastLogin>(event, getLastLoginConfig(secret), lastLogin)
}

/**
 * Read the remembered sign-in. A missing, tampered or foreign cookie reads as none.
 *
 * @param event The request carrying the cookie.
 * @param secret The session secret that sealed the cookie.
 * @returns The last sign-in, or null when there is none.
 */
export async function readLastLogin(event: H3Event, secret: string): Promise<LastLogin | null> {
  const sealed = getCookie(event, LAST_LOGIN_COOKIE_NAME)
  if (!sealed) {
    return null
  }

  try {
    const { data } = await unsealSession(event, getLastLoginConfig(secret), sealed)
    return isLastLogin(data)
      ? { playerId: data.playerId, provider: data.provider, username: data.username }
      : null
  }
  catch {
    return null
  }
}

/** Strip the playerId before the last sign-in leaves the server. */
export function toLastLoginSummary(lastLogin: LastLogin | null): LastLoginSummary | null {
  return lastLogin ? { provider: lastLogin.provider, username: lastLogin.username } : null
}

/** Forget the remembered sign-in, for "not me" on a shared browser. */
export function forgetLastLogin(event: H3Event): void {
  deleteCookie(event, LAST_LOGIN_COOKIE_NAME, LAST_LOGIN_COOKIE)
}

/**
 * Sign back in as the nickname player this browser last used, keeping the same playerId
 * so rooms and games still recognise them. The playerId only ever comes from the sealed
 * cookie, never from the client.
 *
 * @param event The resume request.
 * @param sessionConfig The sign-in session settings; its password also seals the last sign-in.
 * @returns The restored profile.
 */
export async function resumeGuestSession(event: H3Event, sessionConfig: SessionConfig): Promise<PlayerProfile> {
  const session = await useSession<PlayerProfile>(event, sessionConfig)
  if (session.data.provider === 'discord') {
    throw createError({ statusCode: 409, statusMessage: 'ALREADY_LOGGED_IN' })
  }

  const lastLogin = await readLastLogin(event, sessionConfig.password)
  if (lastLogin?.provider !== 'guest') {
    throw createError({ statusCode: 404, statusMessage: 'NO_LAST_LOGIN' })
  }

  const profile: PlayerProfile = {
    playerId: lastLogin.playerId,
    provider: 'guest',
    username: lastLogin.username,
    avatar: null
  }
  await session.update(profile)
  await rememberLastLogin(event, profile, sessionConfig.password)
  return profile
}

/**
 * End the sign-in session but keep the last sign-in. Sessions that began before the
 * last sign-in was remembered at sign-in are remembered here too.
 *
 * @param event The logout request.
 * @param sessionConfig The sign-in session settings.
 */
export async function logoutKeepingLastLogin(event: H3Event, sessionConfig: SessionConfig): Promise<void> {
  const profile = await readSessionProfile(event, sessionConfig)
  if (profile) {
    await rememberLastLogin(event, profile, sessionConfig.password)
  }
  await clearSession(event, sessionConfig)
}

import { defineEventHandler, getRequestHeader, getRequestHost, sendRedirect, updateSession } from 'h3'
import { getAuthSessionConfig, readSessionProfile } from '~~/server/utils/authSession'
import type { PlayerProfile } from '~~/types/player'
import { getDevPlayer, getDevPlayerNumberByHost } from '../devPlayers'

/**
 * Opening any page on a dev player's host signs that player in with the ordinary session
 * cookie. API and socket requests are left alone, so they pass the same checks as always.
 */
export default defineEventHandler(async (event) => {
  const number = getDevPlayerNumberByHost(getRequestHost(event))
  const isPageLoad = event.method === 'GET'
    && !event.path.startsWith('/api/')
    && getRequestHeader(event, 'accept')?.includes('text/html')
  if (number === null || !isPageLoad) {
    return
  }

  const config = getAuthSessionConfig(event)
  const devPlayer = getDevPlayer(number)
  const signedIn = await readSessionProfile(event, config)
  if (signedIn?.playerId === devPlayer.playerId && signedIn.username === devPlayer.username) {
    return
  }

  await updateSession<PlayerProfile>(event, config, devPlayer)
  // Load the page again so it is rendered with the new cookie.
  return sendRedirect(event, event.path)
})

import { getAuthSessionConfig } from '~~/server/utils/authSession'
import { resumeGuestSession } from '~~/server/utils/lastLogin'
import type { PlayerProfile } from '~~/types/player'

/** Sign back in as the nickname player this browser last used, with the same playerId. */
export default defineEventHandler((event): Promise<PlayerProfile> => {
  return resumeGuestSession(event, getAuthSessionConfig(event))
})

import { getAuthSessionConfig } from '~~/server/utils/authSession'
import { readLastLogin, toLastLoginSummary } from '~~/server/utils/lastLogin'
import type { LastLoginSummary } from '~~/types/player'

/** Tell the login page how this browser last signed in, without the playerId. */
export default defineEventHandler(async (event): Promise<{ lastLogin: LastLoginSummary | null }> => {
  const lastLogin = await readLastLogin(event, getAuthSessionConfig(event).password)
  return { lastLogin: toLastLoginSummary(lastLogin) }
})

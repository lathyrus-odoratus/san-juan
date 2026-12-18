import { getAuthSessionConfig } from '~~/server/utils/authSession'
import { logoutKeepingLastLogin } from '~~/server/utils/lastLogin'

export default defineEventHandler(async (event) => {
  // Keep the last sign-in so a nickname player can resume the same playerId later.
  await logoutKeepingLastLogin(event, getAuthSessionConfig(event))
  return { success: true }
})

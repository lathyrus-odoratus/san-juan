import { forgetLastLogin } from '~~/server/utils/lastLogin'

/** "Not me": forget the remembered sign-in on this browser. */
export default defineEventHandler((event): { success: true } => {
  forgetLastLogin(event)
  return { success: true }
})

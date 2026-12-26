import { startDiscordLogin } from '~~/server/utils/discordLogin'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  return sendRedirect(event, startDiscordLogin(event, {
    clientId: config.discordClientId,
    redirectUri: config.discordRedirectUri
  }))
})

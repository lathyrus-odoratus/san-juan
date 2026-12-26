import { getAuthSessionConfig } from '~~/server/utils/authSession'
import { exchangeDiscordCode } from '~~/server/utils/discord'
import { completeDiscordLogin } from '~~/server/utils/discordLogin'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const redirectPath = await completeDiscordLogin(event, {
    exchangeCode: code => exchangeDiscordCode(code, {
      clientId: config.discordClientId,
      clientSecret: config.discordClientSecret,
      redirectUri: config.discordRedirectUri
    }),
    sessionConfig: getAuthSessionConfig(event)
  })

  return sendRedirect(event, redirectPath)
})

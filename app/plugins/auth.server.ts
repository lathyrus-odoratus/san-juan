import type { PlayerProfile } from '~~/types/player'

// Resolve the session during SSR so server-rendered pages already show the logged-in state
// (header greeting, home CTA) instead of the guest version flashing until the client fetch.
// The result travels to the client in the payload via the same useState key useAuth reads.
export default defineNuxtPlugin(async () => {
  const player = useState<PlayerProfile | null>('sj-auth-player', () => null)
  if (player.value !== null) return

  try {
    // useRequestFetch forwards the incoming request's cookies to the internal API call.
    player.value = await useRequestFetch()<PlayerProfile>('/api/users/info')
  }
  catch {
    player.value = null
  }
})

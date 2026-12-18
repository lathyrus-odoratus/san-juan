import { computed } from 'vue'
import type { Ref } from 'vue'
import type { PlayerProfile } from '~~/types/player'

export interface UseAuthReturn {
  isLoggedIn: Ref<boolean> // 現在有沒有登入
  player: Ref<PlayerProfile | null> // 有登入的話放 profile 沒登入 null 
  login: () => void // 包好的 login 函式，return 不使用
  logout: () => Promise<void> // 包好的 logout 函式
}

/**
 * Load the signed-in player into `player`. A sign-in or logout can finish while the
 * request is in flight; its answer then describes the old cookie, so the newer state wins.
 *
 * @param player The shared player state.
 * @param fetchProfile Reads the profile for the current session cookie.
 */
export async function refreshPlayer(player: Ref<PlayerProfile | null>, fetchProfile: () => Promise<PlayerProfile>): Promise<void> {
  const playerAtRequest = player.value

  try {
    const profile = await fetchProfile()
    if (player.value === playerAtRequest) {
      player.value = profile
    }
  }
  catch {
    if (player.value === playerAtRequest) {
      player.value = null
    }
  }
}

/**
 * Discord identity composable. Session lives server-side (httpOnly cookie);
 * `player` is populated by fetching `/api/users/info`.
 */
export function useAuth(): UseAuthReturn {
  const player = useState<PlayerProfile | null>('sj-auth-player', () => null)
  const isLoggedIn = computed(() => player.value !== null)

  async function fetchPlayer(): Promise<void> {
    await refreshPlayer(player, () => $fetch<PlayerProfile>('/api/users/info'))
  }

  function login(): void {
    window.location.href = '/api/auth/discord/login'
  }

  async function logout(): Promise<void> {
    await $fetch('/api/auth/logout', { method: 'POST' })
    player.value = null
  }

  if (import.meta.client && player.value === null) {
    void fetchPlayer()
  }

  return { isLoggedIn, player, login, logout }
}

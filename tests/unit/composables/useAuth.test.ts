import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { logoutToHome, refreshPlayer } from '~~/app/composables/useAuth'
import type { PlayerProfile } from '~~/types/player'

const nickname: PlayerProfile = { playerId: 'guest-1', provider: 'guest', username: '小明', avatar: null }

/** A request whose answer the test decides when to deliver. */
function pendingRequest() {
  let resolve!: (profile: PlayerProfile) => void
  let reject!: (error: Error) => void
  const promise = new Promise<PlayerProfile>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

describe('refreshPlayer', () => {
  it('stores the player the session belongs to', async () => {
    const player = ref<PlayerProfile | null>(null)

    await refreshPlayer(player, () => Promise.resolve(nickname))

    expect(player.value).toEqual(nickname)
  })

  it('clears the player when the session is not signed in', async () => {
    const player = ref<PlayerProfile | null>(nickname)

    await refreshPlayer(player, () => Promise.reject(new Error('AUTH_ERROR')))

    expect(player.value).toBeNull()
  })

  it('keeps a sign-in that finished while an older check was in flight', async () => {
    const player = ref<PlayerProfile | null>(null)
    const check = pendingRequest()

    const refreshing = refreshPlayer(player, () => check.promise)
    player.value = nickname
    check.reject(new Error('AUTH_ERROR'))
    await refreshing

    expect(player.value).toEqual(nickname)
  })

  it('does not let a late answer replace a newer player', async () => {
    const player = ref<PlayerProfile | null>(null)
    const check = pendingRequest()

    const refreshing = refreshPlayer(player, () => check.promise)
    player.value = nickname
    check.resolve({ ...nickname, playerId: 'someone-else' })
    await refreshing

    expect(player.value).toEqual(nickname)
  })
})

describe('logoutToHome', () => {
  it('leaves the page before forgetting the player', async () => {
    const player = ref<PlayerProfile | null>(nickname)
    const steps: string[] = []

    await logoutToHome(
      player,
      async () => { steps.push('logout') },
      async () => { steps.push(`home while signed in: ${player.value !== null}`) }
    )

    expect(steps).toEqual(['logout', 'home while signed in: true'])
    expect(player.value).toBeNull()
  })

  it('still forgets the player when the navigation fails', async () => {
    const player = ref<PlayerProfile | null>(nickname)

    await expect(logoutToHome(player, async () => {}, () => Promise.reject(new Error('aborted')))).rejects.toThrow('aborted')

    expect(player.value).toBeNull()
  })

  it('keeps the player signed in when the server refuses the logout', async () => {
    const player = ref<PlayerProfile | null>(nickname)
    const goHome = vi.fn(async () => {})

    await expect(logoutToHome(player, () => Promise.reject(new Error('offline')), goHome)).rejects.toThrow('offline')

    expect(goHome).not.toHaveBeenCalled()
    expect(player.value).toEqual(nickname)
  })
})

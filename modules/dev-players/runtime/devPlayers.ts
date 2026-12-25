import type { PlayerProfile } from '~~/types/player'

export const DEV_PLAYER_NUMBERS = [1, 2, 3, 4] as const
export type DevPlayerNumber = typeof DEV_PLAYER_NUMBERS[number]

/** The fixed identity of a dev player, the same across dev server restarts. */
export function getDevPlayer(number: DevPlayerNumber): PlayerProfile {
  return {
    playerId: `dev-player-${number}`,
    provider: 'guest',
    username: `玩家 ${number}`,
    avatar: null
  }
}

/**
 * Which dev player a host belongs to. Browsers keep the cookies of `p1.localhost` to
 * `p4.localhost` apart, so each one holds its own sign-in.
 *
 * @param host A host name, with or without a port.
 * @returns The player number, or null for any other host.
 */
export function getDevPlayerNumberByHost(host: string): DevPlayerNumber | null {
  const digit = /^p([1-4])\.localhost(?::\d+)?$/i.exec(host)?.[1]
  return DEV_PLAYER_NUMBERS.find(number => String(number) === digit) ?? null
}

export function getDevPlayerNumberById(playerId: string | null): DevPlayerNumber | null {
  return DEV_PLAYER_NUMBERS.find(number => getDevPlayer(number).playerId === playerId) ?? null
}

/**
 * The address of a page as seen by another player.
 *
 * @param number The dev player, or null for the developer's own sign-in on `localhost`.
 * @param path The page to open, including its query.
 * @param port The dev server port; empty for the default one.
 */
export function getDevPlayerUrl(number: DevPlayerNumber | null, path: string, port: string): string {
  const host = number === null ? 'localhost' : `p${number}.localhost`
  return `http://${host}${port ? `:${port}` : ''}${path}`
}

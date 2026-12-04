/** Shared player profile for Discord and nickname sign-ins. */
export interface PlayerProfile {
  /** Unique player identifier used by rooms and games. */
  playerId: string
  provider: 'discord' | 'guest'
  /** Display name from Discord or the nickname entered by the player. */
  username: string
  avatar: string | null
}

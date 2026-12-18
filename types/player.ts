/** Shared player profile for Discord and nickname sign-ins. */
export interface PlayerProfile {
  /** Unique player identifier used by rooms and games. */
  playerId: string
  provider: 'discord' | 'guest'
  /** Display name from Discord or the nickname entered by the player. */
  username: string
  avatar: string | null
}

/**
 * The last sign-in a browser remembers after logout, so a nickname player can resume
 * the same playerId. Kept in a sealed cookie that only the server can read.
 */
export type LastLogin = Pick<PlayerProfile, 'playerId' | 'provider' | 'username'>

/** What the login page may know about the last sign-in; the playerId stays on the server. */
export type LastLoginSummary = Pick<PlayerProfile, 'provider' | 'username'>

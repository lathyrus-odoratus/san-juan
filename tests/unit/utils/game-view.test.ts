import { describe, expect, it } from 'vitest'
import { describeTurn, getActingPlayerId, getGamePrompt, getHandLimit, getSeatOrder } from '~~/app/utils/gameView'
import { createTableView, VIEWER_ID } from '../fixtures/gameSnapshot'

describe('gameView', () => {
  it('rotates seats so the viewer comes first, keeping clockwise order', () => {
    const seats = getSeatOrder(createTableView(), 'bob').map(seat => seat.profile.playerId)

    expect(seats).toEqual(['bob', 'carol', 'you', 'alice'])
  })

  it('asks only the active player to select a role', () => {
    const snapshot = createTableView()

    expect(getGamePrompt(snapshot, VIEWER_ID)).toEqual({ type: 'select_role' })
    expect(getGamePrompt(snapshot, 'alice')).toEqual({ type: 'wait' })
  })

  it('names who the game waits for: the role picker, then whoever resolves the role', () => {
    const snapshot = createTableView()
    expect(getActingPlayerId(snapshot)).toBe(VIEWER_ID)

    snapshot.phase = 'ROUND_ACTION_RESOLUTION'
    snapshot.turnState.actionPlayerId = 'bob'
    expect(getActingPlayerId(snapshot)).toBe('bob')
  })

  it('marks only the role owner as privileged councillor', () => {
    const snapshot = createTableView()
    snapshot.phase = 'ROUND_ACTION_RESOLUTION'
    snapshot.turnState.selectedRole = 'Councillor'
    snapshot.turnState.selectedRoles = [{ role: 'Councillor', playerId: VIEWER_ID }]
    snapshot.turnState.actionPlayerId = VIEWER_ID

    expect(getGamePrompt(snapshot, VIEWER_ID)).toEqual({ type: 'council', isPrivileged: true })

    snapshot.turnState.actionPlayerId = 'alice'
    expect(getGamePrompt(snapshot, 'alice')).toEqual({ type: 'council', isPrivileged: false })
  })

  it('raises the hand limit with a Tower', () => {
    const viewer = createTableView().players[0]!

    expect(getHandLimit(viewer)).toBe(7)
    expect(getHandLimit({ ...viewer, buildings: [...viewer.buildings, 'tower'] })).toBe(12)
  })

  it('describes whose turn it is', () => {
    const snapshot = createTableView()
    expect(describeTurn(snapshot)).toBe('輪到 You 選擇職業')

    snapshot.phase = 'ROUND_ACTION_RESOLUTION'
    snapshot.turnState.selectedRole = 'Trader'
    snapshot.turnState.actionPlayerId = 'alice'
    expect(describeTurn(snapshot)).toBe('貿易商階段：輪到 Alice')
  })
})

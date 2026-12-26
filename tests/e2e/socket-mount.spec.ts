import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { io } from 'socket.io-client'
import type { ServerError } from '../../types/events'

// The dev server and the production server mount Socket.io differently enough to have broken
// before (`listen` only fires in production), so this starts the build itself.
const BUILT_SERVER = '.output/server/index.mjs'
const PORT = 3991
const BASE_URL = `http://localhost:${PORT}`

let server: ChildProcess | null = null

test.describe('Socket.io on the production build', () => {
  // One worker for both tests, so the build is started once on its port.
  test.describe.configure({ mode: 'serial' })
  test.skip(!existsSync(BUILT_SERVER), 'Needs `npm run build` first; CI builds before the E2E tests.')

  test.beforeAll(async () => {
    server = spawn(process.execPath, [BUILT_SERVER], {
      env: { ...process.env, PORT: String(PORT), NUXT_SESSION_SECRET: 'e2e-only-session-secret-not-for-production' },
      stdio: 'ignore'
    })
    await expect.poll(async () => {
      try {
        return (await fetch(`${BASE_URL}/api/health`)).status
      }
      catch {
        return 0
      }
    }, { timeout: 30000 }).toBe(200)
  })

  test.afterAll(() => {
    server?.kill()
  })

  /** Joins a room over the game namespace and resolves with the server's error reply. */
  async function joinRoomError(cookie?: string): Promise<ServerError> {
    const socket = io(`${BASE_URL}/game`, {
      path: '/socket.io',
      transports: ['polling'],
      extraHeaders: cookie ? { cookie } : {}
    })
    try {
      return await new Promise<ServerError>((resolve, reject) => {
        socket.on('connect_error', reject)
        socket.on('server:error', resolve)
        socket.on('connect', () => {
          socket.emit('client:join_room', { roomId: 'room_missing' })
        })
      })
    }
    finally {
      socket.disconnect()
    }
  }

  test('a visitor without a session reaches the game namespace and is told to log in', async () => {
    expect((await joinRoomError()).code).toBe('AUTH_ERROR')
  })

  test('a signed-in player reaches the game namespace with their session', async () => {
    const login = await fetch(`${BASE_URL}/api/auth/guest/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: '連線測試' })
    })
    const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')

    expect((await joinRoomError(cookie)).code).toBe('ROOM_NOT_FOUND')
  })
})

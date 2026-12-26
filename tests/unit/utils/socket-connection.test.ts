import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reconnectSocket, watchSocketConnection, type ConnectionSocket } from '~~/app/utils/socketConnection'

interface FakeSocket {
  connected: boolean
  listeners: Map<string, Set<() => void>>
  fire: (event: 'connect' | 'disconnect') => void
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
}

function fakeSocket(): FakeSocket & ConnectionSocket {
  const listeners = new Map<string, Set<() => void>>()
  const socket = {
    connected: true,
    listeners,
    on(event: string, listener: () => void) {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener))
      return socket
    },
    off(event: string, listener: () => void) {
      listeners.get(event)?.delete(listener)
      return socket
    },
    fire(event: 'connect' | 'disconnect') {
      socket.connected = event === 'connect'
      for (const listener of listeners.get(event) ?? []) {
        listener()
      }
    },
    connect: vi.fn(),
    disconnect: vi.fn()
  }
  return socket as unknown as FakeSocket & ConnectionSocket
}

describe('watchSocketConnection', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reports a drop once it has lasted longer than the grace period', () => {
    const socket = fakeSocket()
    const onChange = vi.fn()
    watchSocketConnection(socket, onChange, 1500)

    socket.fire('disconnect')
    vi.advanceTimersByTime(1499)
    expect(onChange).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)

    expect(onChange).toHaveBeenLastCalledWith(true)
  })

  it('never reports a drop that ends within the grace period', () => {
    const socket = fakeSocket()
    const onChange = vi.fn()
    watchSocketConnection(socket, onChange, 1500)

    socket.fire('disconnect')
    vi.advanceTimersByTime(1000)
    socket.fire('connect')
    vi.advanceTimersByTime(5000)

    expect(onChange).not.toHaveBeenCalledWith(true)
  })

  it('reports the connection back once the socket reconnects', () => {
    const socket = fakeSocket()
    const onChange = vi.fn()
    watchSocketConnection(socket, onChange, 1500)

    socket.fire('disconnect')
    vi.advanceTimersByTime(2000)
    socket.fire('connect')

    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('stops listening once stopped', () => {
    const socket = fakeSocket()
    const onChange = vi.fn()
    const stop = watchSocketConnection(socket, onChange, 1500)

    socket.fire('disconnect')
    stop()
    vi.advanceTimersByTime(2000)
    socket.fire('connect')

    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('reconnectSocket', () => {
  it('starts a new attempt while the socket is down', () => {
    const socket = fakeSocket()
    socket.connected = false

    reconnectSocket(socket)

    expect(socket.disconnect).toHaveBeenCalledOnce()
    expect(socket.connect).toHaveBeenCalledOnce()
    expect(socket.disconnect.mock.invocationCallOrder[0]).toBeLessThan(socket.connect.mock.invocationCallOrder[0]!)
  })

  it('leaves a connected socket alone', () => {
    const socket = fakeSocket()

    reconnectSocket(socket)

    expect(socket.disconnect).not.toHaveBeenCalled()
    expect(socket.connect).not.toHaveBeenCalled()
  })
})

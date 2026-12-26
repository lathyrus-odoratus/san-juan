import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useVisiblePolling } from '~~/app/composables/useVisiblePolling'

let isHidden = false

function setHidden(hidden: boolean): void {
  isHidden = hidden
  document.dispatchEvent(new Event('visibilitychange'))
}

function mountPolling(refresh: () => Promise<unknown>) {
  return mount(defineComponent({
    setup() {
      useVisiblePolling(refresh, 5000)
      return () => h('div')
    }
  }))
}

describe('useVisiblePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    isHidden = false
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('refreshes every 5 seconds while the tab is in front', async () => {
    const refresh = vi.fn(async () => {})
    mountPolling(refresh)

    await vi.advanceTimersByTimeAsync(4999)
    expect(refresh).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(10000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('pauses while the tab is hidden and refreshes at once when it comes back', async () => {
    const refresh = vi.fn(async () => {})
    mountPolling(refresh)

    setHidden(true)
    await vi.advanceTimersByTimeAsync(20000)
    expect(refresh).not.toHaveBeenCalled()

    setHidden(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('stops after the component is unmounted', async () => {
    const refresh = vi.fn(async () => {})
    const wrapper = mountPolling(refresh)

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(20000)
    setHidden(false)
    await vi.advanceTimersByTimeAsync(0)

    expect(refresh).not.toHaveBeenCalled()
  })

  it('tries again on the next tick after a failed refresh', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const refresh = vi.fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(undefined)
    mountPolling(refresh)

    await vi.advanceTimersByTimeAsync(10000)

    expect(refresh).toHaveBeenCalledTimes(2)
  })
})

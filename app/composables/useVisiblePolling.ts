import { onBeforeUnmount, onMounted } from 'vue'

/**
 * Calls `refresh` every `intervalMs` while the component is mounted and the tab is in front.
 * A hidden tab pauses; coming back refreshes at once. A failed refresh is ignored and the next one retries,
 * so whatever the last successful refresh showed stays on screen.
 *
 * @param refresh Fetches fresh data; it should leave the current data alone when it fails.
 * @param intervalMs Time between refreshes.
 */
export function useVisiblePolling(refresh: () => Promise<unknown>, intervalMs: number): void {
  let timer: ReturnType<typeof setInterval> | null = null
  let isRefreshing = false

  async function runRefresh(): Promise<void> {
    if (isRefreshing) {
      return
    }

    isRefreshing = true
    try {
      await refresh()
    }
    catch (error) {
      console.warn('Refresh failed; retrying on the next tick.', error)
    }
    finally {
      isRefreshing = false
    }
  }

  function start(): void {
    stop()
    timer = setInterval(() => {
      void runRefresh()
    }, intervalMs)
  }

  function stop(): void {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function handleVisibilityChange(): void {
    if (document.hidden) {
      stop()
      return
    }

    void runRefresh()
    start()
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (!document.hidden) {
      start()
    }
  })

  onBeforeUnmount(() => {
    stop()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })
}

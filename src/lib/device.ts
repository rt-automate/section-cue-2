/** Keeps the screen on while mounted. Returns a cleanup function. */
export function keepAwake(): () => void {
  if (!('wakeLock' in navigator)) return () => {}
  let lock: WakeLockSentinel | null = null
  let done = false

  const request = async () => {
    if (done || document.visibilityState !== 'visible' || (lock && !lock.released)) return
    try {
      const next = await navigator.wakeLock.request('screen')
      if (done) void next.release()
      else lock = next
    } catch {
      // Low battery or no tap yet; the next tap tries again.
    }
  }

  void request()
  document.addEventListener('visibilitychange', request)
  document.addEventListener('pointerdown', request)
  return () => {
    done = true
    document.removeEventListener('visibilitychange', request)
    document.removeEventListener('pointerdown', request)
    void lock?.release()
  }
}

export const vibrate = () => {
  navigator.vibrate?.([120, 60, 120])
}

/** localStorage that survives private mode and full storage. */
export const store = {
  get(key: string): string {
    try {
      return localStorage.getItem(`section-cue:${key}`) ?? ''
    } catch {
      return ''
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(`section-cue:${key}`, value)
    } catch {
      // Remembering is a convenience only.
    }
  },
}

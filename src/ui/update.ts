import { registerSW } from 'virtual:pwa-register'

/** When this build was made (UTC), shown to grown-ups. Set in vite.config.ts. */
export const VERSION = __BUILD__
const HALF_HOUR = 30 * 60 * 1000

let reg: ServiceWorkerRegistration | undefined
let ready = false
let onReady = () => {}
let swap: (reload?: boolean) => Promise<void> = async () => {}

/**
 * A new version downloads in the background and waits until she taps Update, so it never swaps mid-sum.
 * We look for one when the app opens, whenever it comes back to the front, and every half hour while it is open.
 */
export function initUpdates(cb: () => void) {
  onReady = cb
  swap = registerSW({
    onNeedRefresh() { ready = true; onReady() },
    onRegisteredSW(_url, r) {
      reg = r
      setInterval(() => void checkUpdate(), HALF_HOUR)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void checkUpdate() })
    },
  })
}

export const updateReady = () => ready

/** Switches to the waiting version and reloads. Progress lives in localStorage, so nothing is lost. */
export function applyUpdate() { void swap(true) }

export type Check = 'ready' | 'latest' | 'offline'

/** Asks the server for a new version and waits until it has downloaded. */
export async function checkUpdate(): Promise<Check> {
  if (ready) return 'ready'
  if (!reg || !navigator.onLine) return 'offline'
  try { await reg.update() } catch { return 'offline' }
  const w = reg.installing
  if (w) await new Promise<void>(res => {
    const f = () => { if (w.state !== 'installing') { w.removeEventListener('statechange', f); res() } }
    w.addEventListener('statechange', f)
  })
  if (reg.waiting) ready = true
  return ready ? 'ready' : 'latest'
}

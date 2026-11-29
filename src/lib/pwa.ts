// Service-worker events, held until the UI asks: an update found before React mounts must not be lost.
type Listener = () => void
let applyUpdate: (() => void) | null = null
let offlineReady = false
const listeners = new Set<Listener>()
const emit = () => listeners.forEach((l) => l())

export function setUpdateReady(apply: () => void) {
  applyUpdate = apply
  emit()
}
export function setOfflineReady() {
  offlineReady = true
  emit()
}
/** The pending update (call it to reload into the new version), if any. */
export const pendingUpdate = () => applyUpdate
/** True once, the first time it's asked after the app became ready offline (so the notice shows once). */
let offlineAnnounced = false
export function takeOfflineReady(): boolean {
  if (!offlineReady || offlineAnnounced) return false
  offlineAnnounced = true
  return true
}
export function subscribe(l: Listener): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/**
 * Ask the browser not to evict our storage (all progress lives in IndexedDB; Safari clears sites unused for a
 * week). Asked once a visit, after a finished session: by then there is something worth keeping.
 */
let persistAsked = false
export function requestPersistence(): void {
  if (persistAsked || typeof navigator === 'undefined' || !navigator.storage?.persist) return
  persistAsked = true
  void navigator.storage.persist().catch(() => {})
}

// ---- Installing the app ----------------------------------------------------------------------------------------
// Chromium fires `beforeinstallprompt` once, early, and only keeps it if the page holds on to the event: main.tsx
// calls listenForInstall() before React mounts. Safari (iOS) has no prompt at all, so it gets instructions.
interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
export interface InstallState {
  /** The browser offered an install prompt we can trigger. */
  canPrompt: boolean
  /** Already running as an installed app (standalone window), or installed during this visit. */
  installed: boolean
  /** iPhone/iPad Safari: no prompt, the learner uses Share → Add to Home Screen. */
  iosHint: boolean
}
let installEvent: InstallEvent | null = null
let installedNow = false
let installListening = false
let installState: InstallState | null = null

export const isStandalone = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)

/** iPhone, iPad (which says "Macintosh" with a touch screen) in a browser rather than an installed app. */
export function isIosBrowser(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): boolean {
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  return ios && !/CriOS|FxiOS|EdgiOS/.test(ua) // other browsers on iOS can't add to the Home Screen the same way
}

function computeInstall(): InstallState {
  const installed = installedNow || isStandalone()
  return { installed, canPrompt: !installed && !!installEvent, iosHint: !installed && !installEvent && isIosBrowser() }
}
const refreshInstall = () => {
  installState = computeInstall()
  emit()
}
/** The current install state (the same object until something changes, as useSyncExternalStore needs). */
export const getInstallState = (): InstallState => (installState ??= computeInstall())

export function listenForInstall(): void {
  if (installListening || typeof window === 'undefined') return
  installListening = true
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // we show our own button instead of the browser's mini-infobar
    installEvent = e as InstallEvent
    refreshInstall()
  })
  window.addEventListener('appinstalled', () => {
    installedNow = true
    installEvent = null
    refreshInstall()
  })
  // opening the installed app in its own window flips display-mode
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', refreshInstall)
}

/** Show the browser's install prompt; true if the learner accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = installEvent
  if (!e) return false
  installEvent = null // a prompt event can be used once
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') installedNow = true
  refreshInstall()
  return outcome === 'accepted'
}

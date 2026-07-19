export type PWAInstallPlatform = 'ios' | 'android' | 'desktop' | 'other'

const DISMISS_STORAGE_KEY = 'funzone-pwa-install-dismissed-at'
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000

export function getPWAInstallPlatform(): PWAInstallPlatform {
  if (typeof navigator === 'undefined') return 'other'

  const ua = navigator.userAgent
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  if (isIosDevice) return 'ios'
  if (/Android/i.test(ua)) return 'android'

  const isDesktopUa = /Windows|Macintosh|Linux/i.test(ua) && !/Mobile|Android/i.test(ua)
  if (isDesktopUa) return 'desktop'

  return 'other'
}

export function isPWAInstallGuideDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY)
    if (!raw) return false

    const dismissedAt = Number(raw)
    if (!Number.isFinite(dismissedAt)) {
      localStorage.removeItem(DISMISS_STORAGE_KEY)
      return false
    }

    return Date.now() - dismissedAt < DISMISS_DURATION_MS
  } catch {
    return false
  }
}

export function dismissPWAInstallGuide(): void {
  try {
    localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()))
  } catch {
    // Ignore storage failures (private mode, quota, etc.)
  }
}

export function clearPWAInstallGuideDismissal(): void {
  try {
    localStorage.removeItem(DISMISS_STORAGE_KEY)
  } catch {
    // Ignore storage failures
  }
}

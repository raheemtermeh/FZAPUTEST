import { API_CONFIG } from '../config/api'
import { isAndroidApp, isNativeApp } from './platform'

/** Custom URL scheme registered in AndroidManifest.xml intent filters. */
export const APP_URL_SCHEME = 'com.zoneco.funzone'

/** In-app route the WebView navigates to after a successful deep-link return. */
export const PAYMENT_CALLBACK_PATH = '/payment/callback'

/**
 * Web-only return URL. Loaded in the browser after ZarinPal redirects through
 * the backend. Must never be used as the final redirect target for APK flows.
 */
export function getWebPaymentReturnUrl(): string {
  const base = API_CONFIG.FRONTEND_URL.replace(/\/$/, '')
  return `${base}/payment/callback`
}

/**
 * Intermediate HTTPS page opened inside the payment Custom Tab. It immediately
 * bounces to the custom scheme so Android reopens the APK. The web app never
 * navigates here during normal web payments.
 */
export function getAndroidPaymentBridgeUrl(): string {
  const base = API_CONFIG.FRONTEND_URL.replace(/\/$/, '')
  return `${base}/payment/app-return`
}

/** Custom-scheme deep link the bridge page redirects to. */
export function getAndroidPaymentDeepLink(search = '', hash = ''): string {
  return `${APP_URL_SCHEME}://payment/callback${search}${hash}`
}

/**
 * Metadata attached to payment-creation API calls so the backend can register
 * the correct ZarinPal callback / post-payment redirect per platform.
 */
export function getPaymentRequestMetadata(): Record<string, string> {
  if (!isAndroidApp()) {
    return { client_platform: 'web' }
  }

  return {
    client_platform: 'android',
    return_url: getAndroidPaymentBridgeUrl(),
  }
}

/**
 * Opens a payment gateway URL.
 *
 * Web: navigate the current tab so the gateway -> backend -> /payment/callback
 * chain stays in one browser context.
 *
 * Android APK: open the gateway in a Chrome Custom Tab via @capacitor/browser.
 * The WebView stays alive (preserving sessionStorage), and the post-payment
 * bridge page or verified App Link brings the user back into the app.
 */
export async function openPaymentGateway(url: string): Promise<void> {
  if (!isNativeApp()) {
    window.location.href = url
    return
  }

  const { Browser } = await import('@capacitor/browser')
  await Browser.open({ url })
}

/**
 * Closes the in-app payment browser if one is open. Safe to call on the web
 * (no-op) and when no browser is open.
 */
export async function closePaymentGateway(): Promise<void> {
  if (!isNativeApp()) {
    return
  }

  try {
    const { Browser } = await import('@capacitor/browser')
    await Browser.close()
  } catch {
    // Best-effort: the browser may already be closed.
  }
}

const PAYMENT_CALLBACK_PREFIXES = ['/payment/callback', '/payment/app-return']

function isPaymentCallbackPath(pathname: string): boolean {
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`
  return PAYMENT_CALLBACK_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  )
}

/**
 * Converts a deep-link URL received via Capacitor `appUrlOpen` / `getLaunchUrl`
 * into an in-app router path. Handles:
 * - HTTPS App Link: `https://zoneco.org/payment/callback?Authority=...`
 * - Custom scheme: `com.zoneco.funzone://payment/callback?Authority=...`
 *
 * Returns `null` for unrelated URLs.
 */
export function parsePaymentReturnUrl(rawUrl: string): string | null {
  if (!rawUrl) {
    return null
  }

  try {
    const parsed = new URL(rawUrl)
    let pathname = parsed.pathname || '/'

    // Custom-scheme URLs put the first segment in the host.
    if ((!pathname || pathname === '/') && parsed.host) {
      pathname = `/${parsed.host}${parsed.pathname}`
    }

    if (!pathname.startsWith('/')) {
      pathname = `/${pathname}`
    }

    if (!isPaymentCallbackPath(pathname)) {
      return null
    }

    // The bridge page only exists to reopen the APK; route to callback inside the app.
    if (pathname.startsWith('/payment/app-return')) {
      return `${PAYMENT_CALLBACK_PATH}${parsed.search}${parsed.hash}`
    }

    return `${pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

/**
 * When the backend falls back to redirecting Android payments to the web callback
 * URL (with `client_platform=android`), bounce from the Custom Tab into the APK
 * via the custom scheme. Web browsers without the app installed stay on the page.
 */
export function bridgeAndroidPaymentReturnToApp(): boolean {
  if (isNativeApp() || !isAndroidBrowser()) {
    return false
  }

  const params = new URLSearchParams(window.location.search)
  if (params.get('client_platform') !== 'android') {
    return false
  }

  if (!params.get('Authority') && !params.get('Token')) {
    return false
  }

  window.location.replace(
    getAndroidPaymentDeepLink(window.location.search, window.location.hash)
  )
  return true
}

function isAndroidBrowser(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

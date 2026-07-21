import { API_CONFIG } from '../config/api'
import { isAndroidApp, isNativeApp } from './platform'

/** Custom URL scheme registered in AndroidManifest.xml intent filters. */
export const APP_URL_SCHEME = 'com.zoneco.funzone'

/**
 * Query flag appended to APK-only payment return URLs. Custom Tab detection
 * requires this marker — Android mobile web browsers must not match.
 */
export const ANDROID_APP_PAYMENT_QUERY = 'fz_app_payment'

/** Runtime trace prefix — filter logcat / remote WebView console with this. */
export const PAY_LOG = '[FZ-PAY]'

export function payLog(step: string, detail?: unknown): void {
  if (detail !== undefined) {
    console.log(PAY_LOG, step, detail)
  } else {
    console.log(PAY_LOG, step)
  }
}

/**
 * Frontend origin for payment return pages ONLY (`VITE_FRONTEND_URL`).
 * Never use `API_CONFIG.API_BASE_URL` here — that is the REST API host.
 */
function getPaymentFrontendBase(): string {
  return API_CONFIG.FRONTEND_URL.replace(/\/$/, '')
}

/** In-app route the WebView navigates to after a successful deep-link return. */
export const PAYMENT_CALLBACK_PATH = '/payment/callback'

/**
 * Web return URL. Loaded in the browser after ZarinPal redirects through
 * the backend. Must never be used as the final redirect target for APK flows.
 */
export function getWebPaymentReturnUrl(): string {
  return `${getPaymentFrontendBase()}/payment/callback`
}

/**
 * Intermediate HTTPS page opened inside the payment Custom Tab. It immediately
 * bounces to the custom scheme so Android reopens the APK. Same frontend origin
 * as web (`VITE_FRONTEND_URL`); only the path differs (`/payment/app-return`).
 *
 * This page is already deployed on beta.zoneco.org. The Custom Tab loads the
 * HOSTED bundle for this hop — not the APK WebView bundle.
 */
export function getAndroidPaymentBridgeUrl(): string {
  const url = new URL(`${getPaymentFrontendBase()}/payment/app-return`)
  url.searchParams.set(ANDROID_APP_PAYMENT_QUERY, '1')
  return url.toString()
}

/** Custom-scheme deep link the bridge page redirects to. */
export function getAndroidPaymentDeepLink(search = '', hash = ''): string {
  return `${APP_URL_SCHEME}://payment/callback${search}${hash}`
}

/**
 * Metadata attached to payment-creation API calls so the backend can register
 * the correct ZarinPal callback / post-payment redirect per platform.
 *
 * The reservation/payment POST itself still goes to `API_CONFIG.API_BASE_URL`.
 * `return_url` is only the frontend bridge page origin + path.
 */
export function getPaymentRequestMetadata(): Record<string, string> {
  if (!isAndroidApp()) {
    payLog('metadata.web', { client_platform: 'web' })
    return { client_platform: 'web' }
  }

  // APK-only return path (does NOT require deploying local reopen code to beta):
  // 1) Backend redirects Custom Tab → https://beta…/payment/app-return?...
  // 2) Hosted app-return (already on beta) opens com.zoneco.funzone://payment/callback?...
  // 3) MainActivity receives Intent → useDeepLinkRouting → APK verifies in WebView
  //
  // Do NOT use /payment/callback here: that runs HOSTED verification and never
  // reopens the APK (proven: beta JS has no reopenAndroidApp after success).
  const returnUrl = getAndroidPaymentBridgeUrl()
  payLog('metadata.android', {
    client_platform: 'android',
    return_url: returnUrl,
  })
  return {
    client_platform: 'android',
    return_url: returnUrl,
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
    payLog('openGateway.web', { url })
    window.location.href = url
    return
  }

  try {
    payLog('openGateway.android.Browser.open', { url })
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url })
  } catch (error) {
    console.error('Failed to open payment gateway in in-app browser:', error)
    throw new Error(
      error instanceof Error
        ? `Could not open payment page: ${error.message}`
        : 'Could not open payment page in the app browser'
    )
  }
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
    payLog('closeGateway.Browser.close')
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
 * - HTTPS App Link: `{VITE_FRONTEND_URL}/payment/callback?Authority=...`
 * - Custom scheme: `com.zoneco.funzone://payment/callback?Authority=...`
 *
 * Returns `null` for unrelated URLs.
 */
export function parsePaymentReturnUrl(rawUrl: string): string | null {
  if (!rawUrl) {
    payLog('parsePaymentReturnUrl.empty')
    return null
  }

  try {
    const parsed = new URL(rawUrl)
    let pathname = parsed.pathname || '/'

    // Custom-scheme URLs encode the route as host + path, e.g.
    // com.zoneco.funzone://payment/callback → host "payment", pathname "/callback".
    const isHttpScheme =
      parsed.protocol === 'http:' || parsed.protocol === 'https:'
    if (!isHttpScheme && parsed.host) {
      const pathPart =
        !pathname || pathname === '/' ? '' : pathname
      pathname = `/${parsed.host}${pathPart}`
    }

    if (!pathname.startsWith('/')) {
      pathname = `/${pathname}`
    }

    if (!isPaymentCallbackPath(pathname)) {
      payLog('parsePaymentReturnUrl.reject', { rawUrl, pathname })
      return null
    }

    // The bridge page only exists to reopen the APK; route to callback inside the app.
    if (pathname.startsWith('/payment/app-return')) {
      const target = `${PAYMENT_CALLBACK_PATH}${parsed.search}${parsed.hash}`
      payLog('parsePaymentReturnUrl.app-return→callback', { rawUrl, target })
      return target
    }

    const target = `${pathname}${parsed.search}${parsed.hash}`
    payLog('parsePaymentReturnUrl.ok', { rawUrl, target })
    return target
  } catch (error) {
    payLog('parsePaymentReturnUrl.error', { rawUrl, error })
    return null
  }
}

/**
 * True when the page is the APK payment Custom Tab (hosted frontend in Chrome),
 * not a normal mobile web browser and not the Capacitor WebView.
 *
 * Requires {@link ANDROID_APP_PAYMENT_QUERY}=1 on the return URL — set only on
 * APK-initiated payments via {@link getAndroidPaymentBridgeUrl}. Web checkout
 * never receives this marker.
 */
export function isAndroidPaymentCustomTab(): boolean {
  if (isNativeApp() || typeof window === 'undefined') {
    return false
  }

  return (
    new URLSearchParams(window.location.search).get(ANDROID_APP_PAYMENT_QUERY) ===
    '1'
  )
}

/**
 * Android Intent URL for Custom Tabs / bridge page.
 */
export function getAndroidPaymentIntentUrl(search = '', hash = ''): string {
  const pathAndQuery = `payment/callback${search}${hash}`
  return (
    `intent://${pathAndQuery}#Intent;` +
    `scheme=${APP_URL_SCHEME};` +
    `package=${APP_URL_SCHEME};` +
    `end`
  )
}

/**
 * Reopen the APK from a HOSTED page running in the Custom Tab.
 *
 * Only useful when that hosted page includes this function (beta deploy).
 * The preferred APK-rebuild-only path uses /payment/app-return instead.
 */
export function reopenAndroidAppAfterVerifiedPayment(): void {
  const inCustomTab = isAndroidPaymentCustomTab()
  payLog('reopenAndroidApp.enter', {
    inCustomTab,
    isNative: isNativeApp(),
    href: typeof window !== 'undefined' ? window.location.href : null,
  })

  if (!inCustomTab) {
    payLog('reopenAndroidApp.skip_not_custom_tab')
    return
  }

  const deepLink = getAndroidPaymentDeepLink(
    window.location.search,
    window.location.hash
  )
  const intentUrl = getAndroidPaymentIntentUrl(
    window.location.search,
    window.location.hash
  )

  payLog('reopenAndroidApp.generated', { deepLink, intentUrl })

  try {
    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    iframe.src = deepLink
    document.body.appendChild(iframe)
    payLog('reopenAndroidApp.iframe_src_set', deepLink)
    window.setTimeout(() => {
      iframe.remove()
    }, 2000)
  } catch (error) {
    payLog('reopenAndroidApp.iframe_failed', error)
  }

  try {
    const anchor = document.createElement('a')
    anchor.href = intentUrl
    anchor.rel = 'noopener'
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    payLog('reopenAndroidApp.anchor_click', intentUrl)
  } catch (error) {
    payLog('reopenAndroidApp.anchor_failed', error)
  }

  try {
    payLog('reopenAndroidApp.location_href', intentUrl)
    window.location.href = intentUrl
  } catch (error) {
    payLog('reopenAndroidApp.intent_failed_fallback_deeplink', { error, deepLink })
    window.location.href = deepLink
  }
}

/**
 * @deprecated Early bridging skipped payment verification. Kept as a no-op so
 * existing imports do not reopen the APK before `payments/callback/` runs.
 */
export function bridgeAndroidPaymentReturnToApp(): boolean {
  return false
}


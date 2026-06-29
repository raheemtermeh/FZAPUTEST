import { isCapacitor } from './capacitorImageUtils'

/**
 * Opens a payment gateway URL.
 *
 * On the web we navigate the current tab so the bank redirect chain
 * (gateway -> backend callback -> /payment/callback) stays in the same window.
 *
 * Inside the Capacitor native app a plain `window.location.href` to an external
 * gateway is ejected to the system browser, and the final redirect back to
 * `https://zoneco.org/payment/callback` then completes *in that browser* instead
 * of the app. We instead open the gateway in an in-app browser (Custom Tab) and
 * rely on the Android App Link / custom-scheme intent filters to bring the user
 * back into the app, where {@link parsePaymentReturnUrl} routes them to the
 * callback page. Keeping the WebView alive also preserves the
 * `pendingReservation` session storage the callback page depends on.
 */
export async function openPaymentGateway(url: string): Promise<void> {
  if (!isCapacitor()) {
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
  if (!isCapacitor()) {
    return
  }

  try {
    const { Browser } = await import('@capacitor/browser')
    await Browser.close()
  } catch {
    // Best-effort: the browser may already be closed.
  }
}

/**
 * Converts a deep-link URL received via the Capacitor `appUrlOpen` event into an
 * in-app router path. Handles both the HTTPS App Link form
 * (`https://zoneco.org/payment/callback?Authority=...`) and the custom-scheme
 * form (`com.zoneco.funzone://payment/callback?Authority=...`).
 *
 * Returns the `path?query#hash` string to navigate to, or `null` when the URL
 * cannot be parsed.
 */
export function parsePaymentReturnUrl(rawUrl: string): string | null {
  if (!rawUrl) {
    return null
  }

  try {
    const parsed = new URL(rawUrl)
    let pathname = parsed.pathname || '/'

    // Custom-scheme URLs (com.zoneco.funzone://payment/callback) put the first
    // path segment in the host, so URL parsing yields an empty pathname.
    if (!pathname || pathname === '/') {
      if (parsed.host) {
        pathname = `/${parsed.host}${parsed.pathname}`
      }
    }

    if (!pathname.startsWith('/')) {
      pathname = `/${pathname}`
    }

    return `${pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

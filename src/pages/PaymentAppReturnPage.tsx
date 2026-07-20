import { useEffect } from 'react'
import {
  getAndroidPaymentDeepLink,
  getAndroidPaymentIntentUrl,
  payLog,
} from '../utils/payment'

/**
 * Android bridge page (hosted on beta.zoneco.org).
 *
 * After the gateway, the backend redirects the Custom Tab here. This page must
 * open the APK via custom scheme / Intent URL. Verification then runs inside
 * the APK WebView on /payment/callback — not on this page.
 *
 * Web payments never hit this route.
 *
 * NOTE: Custom Tab executes the HOSTED copy of this file on beta. Local edits
 * only apply after a beta deploy OR when testing with a local/dev frontend URL.
 * The currently deployed beta page already performs location.replace(deepLink).
 */
export default function PaymentAppReturnPage() {
  useEffect(() => {
    const search = window.location.search
    const hash = window.location.hash
    const deepLink = getAndroidPaymentDeepLink(search, hash)
    const intentUrl = getAndroidPaymentIntentUrl(search, hash)

    payLog('PaymentAppReturnPage.mount', {
      href: window.location.href,
      deepLink,
      intentUrl,
    })

    try {
      const iframe = document.createElement('iframe')
      iframe.style.display = 'none'
      iframe.src = deepLink
      document.body.appendChild(iframe)
      payLog('PaymentAppReturnPage.iframe', deepLink)
    } catch (error) {
      payLog('PaymentAppReturnPage.iframe_failed', error)
    }

    payLog('PaymentAppReturnPage.location_href', intentUrl)
    window.location.href = intentUrl
  }, [])

  const intentHref =
    typeof window !== 'undefined'
      ? getAndroidPaymentIntentUrl(window.location.search, window.location.hash)
      : getAndroidPaymentIntentUrl()

  return (
    <div className="min-h-[var(--layout-main-min-height)] flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4" />
        <h2 className="text-xl font-semibold mb-2">Returning to FunZone…</h2>
        <p className="text-gray-600 mb-4">Please wait while we reopen the app.</p>
        <a
          href={intentHref}
          onClick={() => payLog('PaymentAppReturnPage.manual_link_click', intentHref)}
          className="inline-block w-full rounded-lg bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700"
        >
          Open FunZone
        </a>
      </div>
    </div>
  )
}

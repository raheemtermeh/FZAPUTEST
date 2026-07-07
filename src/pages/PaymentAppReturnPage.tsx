import { useEffect } from 'react'
import { getAndroidPaymentDeepLink } from '../utils/payment'

/**
 * Android-only bridge page. After ZarinPal + backend verification, the backend
 * redirects the Custom Tab here. This page immediately opens the APK via the
 * custom URL scheme; the in-app `appUrlOpen` handler then routes to
 * `/payment/callback` inside the WebView.
 *
 * Web payments never hit this route.
 */
export default function PaymentAppReturnPage() {
  useEffect(() => {
    window.location.replace(
      getAndroidPaymentDeepLink(window.location.search, window.location.hash)
    )
  }, [])

  return (
    <div className="min-h-[var(--layout-main-min-height)] flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4" />
        <h2 className="text-xl font-semibold mb-2">Returning to FunZone…</h2>
        <p className="text-gray-600">Please wait while we reopen the app.</p>
      </div>
    </div>
  )
}

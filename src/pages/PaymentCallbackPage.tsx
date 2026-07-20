import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../state/apiStore'
import { apiClient } from '../services/apiClient'
import { useLanguage } from '../contexts/LanguageContext'
import Icon from '../components/Icon'
import {
  bridgeAndroidPaymentReturnToApp,
  isAndroidPaymentCustomTab,
  payLog,
  reopenAndroidAppAfterVerifiedPayment,
} from '../utils/payment'
import { isNativeApp } from '../utils/platform'

export default function PaymentCallbackPage() {
  const { state, dispatch } = useStore()
  const { t, isRTL } = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [status, setStatus] = useState<'loading' | 'success' | 'failed'>('loading')
  const [message, setMessage] = useState('')
  // Custom Tab = hosted beta page in Chrome (no Capacitor). Never true on desktop web
  // with a normal UA, and never true inside the APK WebView.
  const [androidCustomTab] = useState(() => isAndroidPaymentCustomTab())

  useEffect(() => {
    payLog('PaymentCallbackPage.mount', {
      href: window.location.href,
      isNative: isNativeApp(),
      androidCustomTab,
      search: window.location.search,
    })

    // No-op on web and on current builds (returns false immediately).
    if (bridgeAndroidPaymentReturnToApp()) {
      payLog('PaymentCallbackPage.early_bridge_true_skip_verify')
      return
    }

    handlePaymentCallback()
  }, [])

  const handlePaymentCallback = async () => {
    try {
      const token = searchParams.get('Token')
      const refNum = searchParams.get('RefNum')
      const resCode = searchParams.get('ResCode')
      const traceNo = searchParams.get('TraceNo')
      const authority = searchParams.get('Authority')
      const statusParam = searchParams.get('Status')

      payLog('PaymentCallbackPage.verify.start', {
        hasAuthority: Boolean(authority),
        hasToken: Boolean(token),
        statusParam,
        runtime: isNativeApp() ? 'apk-webview' : androidCustomTab ? 'custom-tab' : 'web',
      })

      if (!token && !authority) {
        setStatus('failed')
        setMessage('Payment token not found')
        payLog('PaymentCallbackPage.verify.missing_token')
        return
      }

      const payload = authority
        ? {
            Authority: authority,
            Status: statusParam,
          }
        : {
            Token: token,
            RefNum: refNum,
            ResCode: resCode,
            TraceNo: traceNo,
          }

      const response: any = await apiClient.post('payments/callback/', payload)
      payLog('PaymentCallbackPage.verify.response', {
        success: response?.success,
        wallet_deposit: response?.wallet_deposit,
      })

      if (response.success) {
        setStatus('success')
        setMessage(response.message || 'Payment completed successfully!')

        // Fallback only: if hosted /payment/callback runs in Custom Tab (old return_url).
        // Preferred Android path verifies inside the APK after /payment/app-return.
        if (androidCustomTab) {
          payLog('PaymentCallbackPage.custom_tab_after_success_attempt_reopen')
          reopenAndroidAppAfterVerifiedPayment()
          return
        }

        if (response.wallet_deposit) {
          if (state.auth.user) {
            try {
              const balanceResponse = await apiClient.get<{ balance: number }>(
                '/customers/wallet/balance/',
                undefined,
                { enabled: false }
              )
              if (balanceResponse.balance !== undefined) {
                dispatch({
                  type: 'login',
                  customer: { ...state.auth.user, balance: balanceResponse.balance }
                })
              }
            } catch (err) {
              console.error('Error fetching balance:', err)
            }
          }

          setTimeout(() => {
            navigate('/wallet')
          }, 3000)
        } else {
          const pendingReservation = sessionStorage.getItem('pendingReservation')
          if (pendingReservation) {
            const reservationData = JSON.parse(pendingReservation)

            dispatch({
              type: 'remove_from_cart',
              cartItemId: reservationData.cartItemId
            })

            dispatch({
              type: 'reserve',
              eventId: reservationData.eventId,
              customerId: state.auth.user?.id,
              numberOfPeople: 0,
              status: 'confirmed'
            })

            sessionStorage.removeItem('pendingReservation')

            setTimeout(() => {
              navigate('/reservations')
            }, 3000)
          } else {
            setTimeout(() => {
              navigate('/reservations')
            }, 3000)
          }
        }
      } else {
        setStatus('failed')
        setMessage(response.error || 'Payment verification failed')

        const isWalletDeposit = window.location.search.includes('wallet') ||
                                sessionStorage.getItem('walletDeposit') === 'true'

        if (isWalletDeposit) {
          sessionStorage.removeItem('walletDeposit')
          setTimeout(() => {
            navigate('/wallet')
          }, 5000)
        } else {
          setTimeout(() => {
            navigate('/cart')
          }, 5000)
        }
      }
    } catch (error) {
      console.error('Payment callback error:', error)
      payLog('PaymentCallbackPage.verify.error', error)
      setStatus('failed')
      setMessage(error instanceof Error ? error.message : 'An error occurred during payment verification')

      setTimeout(() => {
        navigate('/cart')
      }, 5000)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
        {status === 'loading' && (
          <>
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <h2 className="text-xl font-semibold mb-2">
              {t('payment.processing') || 'Processing Payment...'}
            </h2>
            <p className="text-gray-600">
              {t('payment.pleaseWait') || 'Please wait while we verify your payment'}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Icon name="check" className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="text-xl font-semibold text-green-600 mb-2">
              {t('payment.success') || 'Payment Successful!'}
            </h2>
            <p className="text-gray-600 mb-4">{message}</p>
            {androidCustomTab ? (
              <>
                <p className="text-sm text-gray-500 mb-4">
                  {t('payment.returnToAppHint') ||
                    'Returning to the FunZone app… If nothing happens, tap the button below.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    payLog('PaymentCallbackPage.return_button_click')
                    reopenAndroidAppAfterVerifiedPayment()
                  }}
                  className="w-full rounded-lg bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700"
                >
                  {t('payment.returnToApp') || 'Return to FunZone'}
                </button>
              </>
            ) : (
              <p className="text-sm text-gray-500">
                {t('payment.redirecting') || 'Redirecting to your reservations...'}
              </p>
            )}
          </>
        )}

        {status === 'failed' && (
          <>
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Icon name="close" className="w-8 h-8 text-red-600" />
            </div>
            <h2 className="text-xl font-semibold text-red-600 mb-2">
              {t('payment.failed') || 'Payment Failed'}
            </h2>
            <p className="text-gray-600 mb-4">{message}</p>
            {androidCustomTab ? (
              <button
                type="button"
                onClick={() => {
                  payLog('PaymentCallbackPage.fail_return_button_click')
                  reopenAndroidAppAfterVerifiedPayment()
                }}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700"
              >
                {t('payment.returnToApp') || 'Return to FunZone'}
              </button>
            ) : (
              <p className="text-sm text-gray-500">
                {t('payment.redirectingToCart') || 'Redirecting to cart...'}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

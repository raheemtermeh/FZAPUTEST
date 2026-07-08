import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../state/apiStore'
import { apiClient } from '../services/apiClient'
import { useLanguage } from '../contexts/LanguageContext'
import Icon from '../components/Icon'
import { formatCurrency, formatDate, formatPersianNumber, formatTimeRange24 } from '../utils/persianNumbers'
import type { Language } from '../i18n'

type TicketSummary = {
  eventName: string
  startTime: string
  endTime: string
  numberOfPeople: number
  totalAmount: number
}

function formatTimeRangeHelper(startTime: string, endTime: string, language: Language): string {
  try {
    const start = new Date(startTime)
    const end = new Date(endTime)
    const startTimeStr = start.toTimeString().slice(0, 5)
    const endTimeStr = end.toTimeString().slice(0, 5)
    return formatTimeRange24(startTimeStr, endTimeStr, language)
  } catch {
    return startTime
  }
}

export default function PaymentCallbackPage() {
  const { state, dispatch } = useStore()
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [status, setStatus] = useState<'loading' | 'success' | 'failed'>('loading')
  const [message, setMessage] = useState('')
  const [ticketSummary, setTicketSummary] = useState<TicketSummary | null>(null)

  useEffect(() => {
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

      if (!token && !authority) {
        setStatus('failed')
        setMessage('Payment token not found')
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

      if (response.success) {
        setStatus('success')
        setMessage(response.message || 'Payment completed successfully!')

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

            if (reservationData.cartItemId) {
              dispatch({
                type: 'remove_from_cart',
                cartItemId: reservationData.cartItemId
              })
            }

            dispatch({
              type: 'reserve',
              eventId: reservationData.eventId,
              customerId: state.auth.user?.id || '',
              numberOfPeople: reservationData.numberOfPeople || 1,
              status: 'confirmed'
            })

            if (reservationData.eventName) {
              setTicketSummary({
                eventName: reservationData.eventName,
                startTime: reservationData.startTime,
                endTime: reservationData.endTime,
                numberOfPeople: reservationData.numberOfPeople || 1,
                totalAmount: reservationData.totalAmount || 0,
              })
            }

            sessionStorage.removeItem('pendingReservation')
          }

          setTimeout(() => {
            navigate('/reservations')
          }, 5000)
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
      setStatus('failed')
      setMessage(error instanceof Error ? error.message : 'An error occurred during payment verification')

      setTimeout(() => {
        navigate('/cart')
      }, 5000)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <div className="max-w-md w-full card p-6 md:p-8 text-center space-y-6">
        {status === 'loading' && (
          <>
            <div className="w-16 h-16 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin mx-auto"></div>
            <h2 className="text-xl font-semibold mb-2">
              {t('payment.processing') || 'Processing Payment...'}
            </h2>
            <p className="text-slate-400">
              {t('payment.pleaseWait') || 'Please wait while we verify your payment'}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-r from-green-500 to-emerald-500 mx-auto grid place-items-center shadow-glow">
              <Icon name="check" className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
            </div>
            <div>
              <h2 className="text-responsive-xl font-bold text-gradient mb-2">
                {ticketSummary
                  ? t('pages.reservation.reservationConfirmed')
                  : (t('payment.success') || 'Payment Successful!')}
              </h2>
              <p className="text-responsive-sm text-slate-400">
                {ticketSummary
                  ? t('pages.reservation.reservationConfirmedDesc', { eventName: ticketSummary.eventName })
                  : message}
              </p>
            </div>

            {ticketSummary && (
              <div className="space-y-3 text-right">
                <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                  <span className="text-responsive-sm text-slate-400">{t('pages.reservation.event')}</span>
                  <span className="text-responsive-sm font-medium">{ticketSummary.eventName}</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                  <span className="text-responsive-sm text-slate-400">{t('pages.reservation.dateTime')}</span>
                  <span className="text-responsive-sm font-medium">
                    {formatDate(ticketSummary.startTime, language)} • {formatTimeRangeHelper(ticketSummary.startTime, ticketSummary.endTime, language)}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                  <span className="text-responsive-sm text-slate-400">{t('pages.reservation.people')}</span>
                  <span className="text-responsive-sm font-medium">{formatPersianNumber(ticketSummary.numberOfPeople)}</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                  <span className="text-responsive-sm text-slate-400">{t('pages.reservation.total')}</span>
                  <span className="text-responsive-sm font-bold text-green-400">
                    {formatCurrency(ticketSummary.totalAmount, language, t('common.currency'))}
                  </span>
                </div>
              </div>
            )}

            <p className="text-sm text-slate-500">
              {t('payment.redirecting') || 'Redirecting to your reservations...'}
            </p>
          </>
        )}

        {status === 'failed' && (
          <>
            <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto">
              <Icon name="close" className="w-8 h-8 text-red-400" />
            </div>
            <h2 className="text-xl font-semibold text-red-400 mb-2">
              {t('payment.failed') || 'Payment Failed'}
            </h2>
            <p className="text-slate-400 mb-4">{message}</p>
            <p className="text-sm text-slate-500">
              {t('payment.redirectingToCart') || 'Redirecting to cart...'}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

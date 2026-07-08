import { useState, useEffect } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useStore, useCart, useCartTotal } from '../state/apiStore'
import Icon from '../components/Icon'
import { useLanguage } from '../contexts/LanguageContext'
import { formatPersianNumber, formatCountdown, formatCurrency, formatDate, formatTimeRange24 } from '../utils/persianNumbers'
import { apiClient } from '../services/apiClient'
import { getDefaultVenueImage } from '../utils/imageRetry'
import { normalizeImageUrl } from '../utils/capacitorImageUtils'
import { openPaymentGateway, getPaymentRequestMetadata } from '../utils/payment'
import type { Language } from '../i18n'

type ReservedSummary = {
  name: string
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

// Simple in-memory cache for wallet balance to avoid
// calling the balance API more than once every 3 seconds
let walletBalanceCache: { value: number; timestamp: number } | null = null

export default function CartPage() {
  const { state, dispatch } = useStore()
  const { t, isRTL, language } = useLanguage()
  const navigate = useNavigate()
  const cartItems = useCart()
  const cartTotal = useCartTotal()
  
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [isReserving, setIsReserving] = useState<string | null>(null)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [reservedEvent, setReservedEvent] = useState<ReservedSummary | null>(null)
  const [timeRemaining, setTimeRemaining] = useState<number>(0)
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'zarinpal'>('zarinpal')
  const [walletBalance, setWalletBalance] = useState(state.auth.user?.balance || 0)
  const [isLoadingBalance, setIsLoadingBalance] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [selectedCartItem, setSelectedCartItem] = useState<any>(null)

  const inProgressItems = cartItems.filter(item => item.status === 'in_progress')
  const pendingItems = cartItems.filter(item => item.status === 'pending')
  
  // Calculate time remaining for cart items (10 minutes = 600 seconds)
  const CART_EXPIRY_TIME = 10 * 60 * 1000 // 10 minutes in milliseconds
  
  // Get the oldest cart item to calculate countdown
  const oldestCartItem = cartItems.length > 0 ? 
    cartItems.reduce((oldest, current) => 
      new Date(current.addedAt) < new Date(oldest.addedAt) ? current : oldest
    ) : null
  
  // Calculate time remaining
  useEffect(() => {
    if (!oldestCartItem) {
      setTimeRemaining(0)
      return
    }
    
    const addedTime = new Date(oldestCartItem.addedAt).getTime()
    const currentTime = new Date().getTime()
    const elapsed = currentTime - addedTime
    const remaining = Math.max(0, CART_EXPIRY_TIME - elapsed)
    
    setTimeRemaining(remaining)
    
    const interval = setInterval(() => {
      const now = new Date().getTime()
      const newElapsed = now - addedTime
      const newRemaining = Math.max(0, CART_EXPIRY_TIME - newElapsed)
      
      setTimeRemaining(newRemaining)
      
      // If time is up, remove expired items
      if (newRemaining === 0) {
        const expiredItems = cartItems.filter(item => {
          const itemAddedTime = new Date(item.addedAt).getTime()
          const itemElapsed = now - itemAddedTime
          return itemElapsed >= CART_EXPIRY_TIME
        })
        
        expiredItems.forEach(item => {
          dispatch({ type: 'remove_from_cart', cartItemId: item.id })
        })
        
        if (expiredItems.length > 0) {
          dispatch({
            type: 'show_notification',
            message: t('pages.cart.itemsExpired'),
            notificationType: 'warning'
          })
        }
      }
    }, 1000)
    
    return () => clearInterval(interval)
  }, [cartItems, dispatch, t, oldestCartItem, CART_EXPIRY_TIME])
  
  // Format time remaining as MM:SS with Persian numbers
  const formatTimeRemaining = (milliseconds: number) => {
    const totalSeconds = Math.floor(milliseconds / 1000)
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    return formatCountdown(0, minutes, seconds, language)
  }
  

  const handleCancelReservation = (reservationId: string) => {
    // In a real app, this would make an API call
    console.log('Cancel reservation:', reservationId)
  }

  const handleCheckout = () => {
    // In real app, process payment here
    setShowConfirmation(true)
    setTimeout(() => setShowConfirmation(false), 3000)
  }

  // Initialize balance from user object
  useEffect(() => {
    if (state.auth.user?.balance !== undefined) {
      setWalletBalance(state.auth.user.balance)
    }
  }, [state.auth.user?.balance])

  // Fetch wallet balance when component mounts or user changes
  useEffect(() => {
    if (state.auth.user) {
      fetchWalletBalance()
    }
  }, [state.auth.user])

  const fetchWalletBalance = async () => {
    if (!state.auth.user) return

    // Use cached balance if it is fresh (younger than 3 seconds)
    const now = Date.now()
    if (walletBalanceCache && now - walletBalanceCache.timestamp < 3000) {
      setWalletBalance(walletBalanceCache.value)
      // Also keep the global store in sync
      dispatch({
        type: 'login',
        customer: { ...state.auth.user, balance: walletBalanceCache.value }
      })
      return
    }

    try {
      setIsLoadingBalance(true)
      const response = await apiClient.get<{ balance: number }>(
        '/customers/wallet/balance/',
        undefined,
        { enabled: false }
      )
      if (response.balance !== undefined) {
        // Update state
        setWalletBalance(response.balance)

        // Update 3-second cache
        walletBalanceCache = {
          value: response.balance,
          timestamp: Date.now()
        }

        // Update user balance in store
        dispatch({
          type: 'login',
          customer: { ...state.auth.user, balance: response.balance }
        })
      }
    } catch (err) {
      console.error('Error fetching balance:', err)
    } finally {
      setIsLoadingBalance(false)
    }
  }

  const createCartReservation = async (cartItem: (typeof cartItems)[number]) => {
    if (!state.auth.user) {
      return null
    }

    const totalAmount = cartItem.totalPrice
    const isGatewayPayment = paymentMethod === 'zarinpal'

    const reservationData = {
      event: cartItem.event.id,
      customer: state.auth.user.id,
      number_of_people: cartItem.numberOfPeople,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      status: isGatewayPayment ? 'pending' as const : 'confirmed' as const,
      reservation_date: new Date().toISOString(),
      ...getPaymentRequestMetadata(),
    }

    return apiClient.post<{
      reservation_id?: string
      payment_id?: string
      payment_url?: string
      total_amount?: number
    }>('reservations/', reservationData)
  }

  const redirectToPaymentGateway = async (
    cartItem: (typeof cartItems)[number],
    newReservation: { reservation_id?: string; payment_id?: string; payment_url?: string }
  ) => {
    if (!newReservation.payment_url) {
      throw new Error(t('payment.reservationFailed') || 'رزرو ناموفق بود')
    }

    sessionStorage.setItem('pendingReservation', JSON.stringify({
      reservationId: newReservation.reservation_id,
      paymentId: newReservation.payment_id,
      eventId: cartItem.event.id,
      cartItemId: cartItem.id,
      eventName: cartItem.event.name,
      startTime: cartItem.event.start_time,
      endTime: cartItem.event.end_time,
      numberOfPeople: cartItem.numberOfPeople,
      totalAmount: cartItem.totalPrice,
      fromCart: true,
    }))

    await openPaymentGateway(newReservation.payment_url)
  }

  const removeItem = (cartItemId: string) => {
    dispatch({ type: 'remove_from_cart', cartItemId })
  }

  const handleBulkConfirmReservations = async () => {
    if (!state.auth.user) {
      // Store the current URL for redirect after login
      const currentUrl = `/cart`
      dispatch({ type: 'set_redirect_url', url: currentUrl })
      navigate('/login')
      return
    }

    const allCartItems = [...inProgressItems, ...pendingItems]
    const totalAmount = allCartItems.reduce((sum, item) => sum + item.totalPrice, 0)

    // Check wallet balance if wallet payment is selected
    if (paymentMethod === 'wallet') {
      if (walletBalance < totalAmount) {
        alert(t('payment.insufficientBalance') || 'موجودی کیف پول کافی نیست')
        return
      }
    }

    // Show payment method selection modal if not already selected
    if (!paymentMethod) {
      setShowPaymentModal(true)
      return
    }

    setIsReserving('bulk')
    
    try {
      if (paymentMethod === 'zarinpal') {
        const cartItem = allCartItems[0]
        const newReservation = await createCartReservation(cartItem)
        if (!newReservation) {
          return
        }

        await redirectToPaymentGateway(cartItem, newReservation)
        return
      }

      const confirmedItems: (typeof cartItems)[number][] = []
      const errors: string[] = []
      let totalPaid = 0

      for (const cartItem of allCartItems) {
        try {
          const newReservation = await createCartReservation(cartItem)
          if (!newReservation) {
            continue
          }

          confirmedItems.push(cartItem)
          totalPaid += cartItem.totalPrice

          dispatch({
            type: 'remove_from_cart',
            cartItemId: cartItem.id
          })

          dispatch({
            type: 'reserve',
            eventId: cartItem.event.id,
            customerId: state.auth.user.id,
            numberOfPeople: cartItem.numberOfPeople,
            status: 'confirmed'
          })
        } catch (error) {
          console.error(`Failed to create reservation for ${cartItem.event.name}:`, error)
          const errorMessage = error instanceof Error ? error.message : 'Unknown error'
          if (errorMessage.includes('Insufficient') || errorMessage.includes('balance')) {
            errors.push(`${cartItem.event.name}: ${t('payment.insufficientBalance') || 'موجودی کیف پول کافی نیست'}`)
          } else {
            errors.push(`${cartItem.event.name}: ${errorMessage}`)
          }
        }
      }

      if (paymentMethod === 'wallet' && confirmedItems.length > 0) {
        const newBalance = walletBalance - totalPaid
        setWalletBalance(newBalance)
        dispatch({
          type: 'login',
          customer: { ...state.auth.user, balance: newBalance }
        })
      }

      if (confirmedItems.length > 0) {
        const firstItem = confirmedItems[0]
        setReservedEvent({
          name: confirmedItems.length === 1
            ? firstItem.event.name
            : `${confirmedItems.length} ${t('common.events') || 'events'}`,
          startTime: firstItem.event.start_time,
          endTime: firstItem.event.end_time,
          numberOfPeople: confirmedItems.reduce((sum, item) => sum + item.numberOfPeople, 0),
          totalAmount: totalPaid,
        })
        setShowSuccessModal(true)
      }

      if (errors.length > 0) {
        alert(`${t('payment.someReservationsFailed') || 'برخی از رزروها ناموفق بودند'}:\n${errors.join('\n')}`)
      }
    } catch (error) {
      console.error('Failed to create bulk reservations:', error)
      alert(`${t('payment.reservationFailed') || 'رزرو ناموفق بود'}: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsReserving(null)
    }
  }

  if (showConfirmation) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 text-center space-y-6 sm:space-y-8 ${isRTL ? 'rtl' : 'ltr'}`}>
        <div className="w-20 h-20 sm:w-24 sm:h-24 md:w-32 md:h-32 rounded-full bg-gradient-to-r from-green-500 to-teal-500 mx-auto grid place-items-center shadow-glow-teal animate-scale-in">
          <Icon name="check" className="w-10 h-10 sm:w-12 sm:h-12 md:w-16 md:h-16 text-white" />
        </div>
        <div className="space-y-3">
          <h1 className="text-responsive-xl sm:text-responsive-2xl font-bold text-gradient">{t('common.orderConfirmed')}</h1>
          <p className="text-responsive-sm text-slate-400">{t('common.reservationPlacedSuccessfully')}</p>
        </div>
        <div className="space-y-2 sm:space-y-3">
          <p className="text-responsive-sm text-slate-300">{t('common.orderNumber')}: FUNZ-{Date.now().toString().slice(-6)}</p>
          <p className="text-responsive-sm text-slate-300">{t('common.confirmationEmailSent')}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
          <NavLink to="/profile" className="btn-primary">
            {t('common.viewReservations')}
          </NavLink>
          <NavLink to="/events" className="btn-ghost">
            {t('common.browseMoreEvents')}
          </NavLink>
        </div>
      </div>
    )
  }

  if (!state.auth.user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className={`card p-6 md:p-8 max-w-md w-full text-center space-y-6 ${isRTL ? 'rtl' : 'ltr'}`}>
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-r from-purple-500 to-teal-500 mx-auto grid place-items-center shadow-glow">
            <Icon name="cart" className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
          </div>
          <div className="space-y-2">
            <h1 className="text-responsive-xl font-bold text-gradient">{t('common.signInRequired')}</h1>
            <p className="text-responsive-sm text-slate-400">{t('common.signInToViewCart')}</p>
          </div>
          <NavLink to="/login" className="btn-primary w-full">
            {t('common.signIn')}
          </NavLink>
        </div>
      </div>
    )
  }

  return (
    <div className={`space-y-6 md:space-y-8 ${isRTL ? 'rtl' : 'ltr'}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-responsive-2xl font-bold text-gradient">{t('common.myCart')}</h1>
            <p className="text-responsive-sm text-slate-400 mt-1">
              {t('common.manageReservationsAndHistory')}
            </p>
          </div>
        </div>
        
      </div>

      {/* Countdown Timer */}
      {cartItems.length > 0 && timeRemaining > 0 && (
        <div className="card p-4 md:p-6 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border border-yellow-500/20">
          <div className="flex items-center justify-center gap-3">
            <Icon name="clock" className="w-5 h-5 text-yellow-400" />
            <div className="text-center">
              <div className="text-responsive-xl font-bold text-yellow-400 font-mono">
                {formatTimeRemaining(timeRemaining)}
              </div>
            </div>
          </div>
        </div>
      )}


      {/* Cart Content */}
        <div className="space-y-6">
          {inProgressItems.length === 0 && pendingItems.length === 0 ? (
            <div className="card p-6 md:p-8 text-center">
              <Icon name="cart" className="w-12 h-12 sm:w-16 sm:h-16 text-slate-600 mx-auto mb-4" />
              <h3 className="text-lg sm:text-xl font-semibold text-slate-400 mb-2">{t('common.cartIsEmpty')}</h3>
              <p className="text-responsive-sm text-slate-500 mb-6">
                {t('common.discoverAmazingEvents')}
              </p>
              <NavLink to="/events" className="btn-primary">
                {t('common.browseEvents')}
              </NavLink>
            </div>
          ) : (
            <>
              {/* Pending Items */}
              {pendingItems.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Icon name="clock" className="w-5 h-5 text-yellow-400" />
                    <h3 className="text-lg font-semibold text-yellow-400">{t('common.pendingReservations')}</h3>
                    <span className="px-2 py-1 text-xs bg-yellow-500/20 text-yellow-400 rounded-full">
                      {formatPersianNumber(pendingItems.length)}
                    </span>
                  </div>
                  <div className="space-y-4">
                    {pendingItems.map((cartItem) => (
                      <div key={cartItem.id} className="card p-4 md:p-6 border-l-4 border-yellow-500">
                        <div className="flex items-start gap-4">
                          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg bg-slate-800 flex-shrink-0 overflow-hidden">
                            <img
                              src={normalizeImageUrl(cartItem.event.social_hub?.image_url || getDefaultVenueImage(cartItem.event.social_hub?.id))}
                              alt={cartItem.event.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                const target = e.currentTarget;
                                if (!target.src.includes('placeholder-venue')) {
                                  target.src = getDefaultVenueImage(cartItem.event.social_hub?.id);
                                }
                              }}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-responsive-base truncate">
                                {cartItem.event.name}
                              </h3>
                              <span className="px-2 py-1 bg-yellow-500/20 text-yellow-400 text-xs rounded-full">
                                {t('common.pending')}
                              </span>
                            </div>
                            <p className="text-responsive-sm text-slate-400 mt-1">
                              {cartItem.event.social_hub?.name}
                            </p>
                            <div className="flex items-center gap-4 mt-2 text-responsive-sm text-slate-300">
                              <span>{formatPersianNumber(cartItem.numberOfPeople)} {t('common.people')}</span>
                              <span>{formatCurrency(cartItem.totalPrice, language, t('common.currency'))}</span>
                            </div>
                            <div className="mt-2 p-2 bg-yellow-500/10 rounded-lg">
                              <p className="text-xs text-yellow-400">
                                {t('common.pendingReservationWarning')}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => removeItem(cartItem.id)}
                            className="btn-ghost btn-sm text-red-400 hover:text-red-300 hover:bg-red-500/10"
                          >
                            <Icon name="close" className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* In Progress Items */}
              {inProgressItems.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Icon name="cart" className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-blue-400">{t('common.inProgressReservations')}</h3>
                    <span className="px-2 py-1 text-xs bg-blue-500/20 text-blue-400 rounded-full">
                      {formatPersianNumber(inProgressItems.length)}
                    </span>
                  </div>
              <div className="space-y-4">
                {inProgressItems.map((cartItem) => (
                  <div key={cartItem.id} className="card p-4 md:p-6">
                    <div className="flex items-start gap-4">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg bg-slate-800 flex-shrink-0 overflow-hidden">
                        <img
                          src={cartItem.event.social_hub?.image_url || getDefaultVenueImage(cartItem.event.social_hub?.id)}
                          alt={cartItem.event.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (!target.src.includes('placeholder-venue')) {
                              target.src = getDefaultVenueImage(cartItem.event.social_hub?.id);
                            }
                          }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold text-responsive-base truncate">
                            {cartItem.event.name}
                          </h3>
                          <span className="px-2 py-1 bg-yellow-500/20 text-yellow-400 text-xs rounded-full">
                            {t('common.inProgress')}
                          </span>
                        </div>
                        <p className="text-responsive-sm text-slate-400 mt-1">
                          {cartItem.event.social_hub?.name}
                        </p>
                        <div className="flex items-center gap-4 mt-2 text-responsive-sm text-slate-300">
                          <span>{formatPersianNumber(cartItem.numberOfPeople)} {t('common.people')}</span>
                          <span>{formatCurrency(cartItem.totalPrice, language, t('common.currency'))}</span>
                        </div>
                        {/* Minimum Seats Progress */}
                        {cartItem.event.minimum_seats_progress && (
                          <div className="mt-3 p-3 bg-slate-800/40 rounded-xl">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-responsive-sm text-slate-400">{t('pages.cart.minimumSeats')}</span>
                              <span className="text-responsive-sm font-medium">
                                {cartItem.event.minimum_seats_progress.currently_reserved}/{cartItem.event.minimum_seats_progress.minimum_required}
                              </span>
                            </div>
                            <div className="w-full bg-slate-700 rounded-full h-2">
                              <div 
                                className="bg-gradient-to-r from-purple-500 to-teal-500 h-2 rounded-full transition-all duration-300"
                                style={{ width: `${cartItem.event.minimum_seats_progress.progress_percentage}%` }}
                              ></div>
                            </div>
                            <div className="flex items-center justify-between mt-2 text-xs text-slate-400">
                              <span>
                                {cartItem.event.minimum_seats_progress.remaining_needed > 0 
                                  ? t('pages.cart.needMoreSeats', { count: cartItem.event.minimum_seats_progress.remaining_needed })
                                  : t('pages.cart.minimumMet')
                                }
                              </span>
                              <span className={cartItem.event.minimum_seats_progress.meets_requirement ? 'text-green-400' : 'text-yellow-400'}>
                                {Math.round(cartItem.event.minimum_seats_progress.progress_percentage)}%
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => removeItem(cartItem.id)}
                        className="btn-ghost btn-sm text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      >
                        <Icon name="close" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
                </div>
              )}

              {/* Cart Summary */}
              <div className="card p-4 md:p-6">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-responsive-sm text-slate-400">{t('common.subtotal')}</span>
                    <span className="font-semibold text-responsive-base">{formatCurrency(cartTotal, language, t('common.currency'))}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-responsive-sm text-slate-400">{t('common.serviceFee')}</span>
                    <span className="font-semibold text-responsive-base">{formatCurrency(0, language, t('common.currency'))}</span>
                  </div>
                  <div className="border-t border-slate-700 pt-4">
                    <div className="flex justify-between items-center">
                      <span className="text-responsive-base font-semibold">{t('common.total')}</span>
                      <span className="text-responsive-lg font-bold text-gradient">{formatCurrency(cartTotal, language, t('common.currency'))}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Method Selection */}
              {(inProgressItems.length > 0 || pendingItems.length > 0) && (
                <div className="card p-4 md:p-6">
                  <div className="space-y-4">
                    <label className="block text-responsive-sm font-medium text-slate-300">
                      {t('payment.selectPaymentMethod')}
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('wallet')}
                        className={`p-4 rounded-xl border-2 transition-all ${
                          paymentMethod === 'wallet'
                            ? 'border-purple-500 bg-purple-500/20'
                            : 'border-slate-700 bg-slate-800/40 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-2">
                          <Icon name="wallet" className="w-6 h-6" />
                          <span className="text-responsive-sm font-medium">{t('payment.wallet')}</span>
                          {isLoadingBalance ? (
                            <span className="text-xs text-slate-400">{t('common.loading')}</span>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {formatCurrency(walletBalance, language, t('common.currency'), 0)}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('zarinpal')}
                        className={`p-4 rounded-xl border-2 transition-all ${
                          paymentMethod === 'zarinpal'
                            ? 'border-purple-500 bg-purple-500/20'
                            : 'border-slate-700 bg-slate-800/40 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-2">
                          <Icon name="price" className="w-6 h-6" />
                          <span className="text-responsive-sm font-medium">{t('payment.direct')}</span>
                          <span className="text-xs text-slate-400">{t('payment.directDesc')}</span>
                        </div>
                      </button>
                    </div>
                    {paymentMethod === 'wallet' && walletBalance < cartTotal && (
                      <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg">
                        <p className="text-xs text-red-300">{t('payment.insufficientBalance')}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Bulk Confirm Button */}
              {(inProgressItems.length > 0 || pendingItems.length > 0) && (
                <div className="card p-4 md:p-6">
                  <div className="text-center space-y-4">
                    <button
                      onClick={handleBulkConfirmReservations}
                      disabled={isReserving === 'bulk' || (paymentMethod === 'wallet' && walletBalance < cartTotal)}
                      className="btn-primary btn-lg w-full disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isReserving === 'bulk' ? (
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>{t('common.processing')}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Icon name="check" className="w-5 h-5" />
                          <span>{t('pages.cart.confirmAllReservations')}</span>
                        </div>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

      

      {/* Success Modal */}
      {showSuccessModal && reservedEvent && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 md:p-8 max-w-md w-full text-center space-y-6">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-r from-green-500 to-emerald-500 mx-auto grid place-items-center shadow-glow">
              <Icon name="check" className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
            </div>
            <div>
              <h2 className="text-responsive-xl font-bold text-gradient mb-2">{t('pages.reservation.reservationConfirmed')}</h2>
              <p className="text-responsive-sm text-slate-400">
                {t('pages.reservation.reservationConfirmedDesc', { eventName: reservedEvent.name })}
              </p>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                <span className="text-responsive-sm text-slate-400">{t('pages.reservation.event')}</span>
                <span className="text-responsive-sm font-medium">{reservedEvent.name}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                <span className="text-responsive-sm text-slate-400">{t('pages.reservation.dateTime')}</span>
                <span className="text-responsive-sm font-medium">
                  {formatDate(reservedEvent.startTime, language)} • {formatTimeRangeHelper(reservedEvent.startTime, reservedEvent.endTime, language)}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                <span className="text-responsive-sm text-slate-400">{t('pages.reservation.people')}</span>
                <span className="text-responsive-sm font-medium">{formatPersianNumber(reservedEvent.numberOfPeople)}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-800/40 rounded-xl">
                <span className="text-responsive-sm text-slate-400">{t('pages.reservation.total')}</span>
                <span className="text-responsive-sm font-bold text-green-400">{formatCurrency(reservedEvent.totalAmount, language, t('common.currency'))}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => navigate('/profile')}
                className="btn-ghost flex-1"
              >
                {t('pages.reservation.viewReservations')}
              </button>
              <button 
                onClick={() => {
                  setShowSuccessModal(false)
                  setReservedEvent(null)
                }}
                className="btn-primary flex-1"
              >
                {t('pages.reservation.continueExploring')}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

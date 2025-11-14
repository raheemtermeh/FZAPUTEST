import { useState, useEffect } from 'react'
import { useSearchParams, NavLink } from 'react-router-dom'
import { useStore, useUserReservations, useCart } from '../state/apiStore'
import { useEnrichedReservations } from '../hooks/useEnrichedReservations'
import Icon from '../components/Icon'
import BackButton from '../components/BackButton'
import { useLanguage } from '../contexts/LanguageContext'
import { formatPersianNumber } from '../utils/persianNumbers'
import { formatEventDate } from '../utils/solarHijriCalendar'
import { apiClient } from '../services/apiClient'
import { getCorrectEventStatus } from '../utils/eventStatusUpdater'

export default function ReservationsPage() {
  const { state, dispatch } = useStore()
  const { t, isRTL } = useLanguage()
  const [searchParams, setSearchParams] = useSearchParams()
  const userReservations = useUserReservations()
  const cartItems = useCart()
  const { enrichedReservations, loading: enriching } = useEnrichedReservations()
  const [selectedStatus, setSelectedStatus] = useState<string>('all')

  // Get status from URL params
  useEffect(() => {
    const status = searchParams.get('status')
    if (status) {
      setSelectedStatus(status)
    }
  }, [searchParams])

  // Convert cart items to pending reservations format
  const cartAsPendingReservations = cartItems.map(cartItem => ({
    id: cartItem.id,
    event: cartItem.event,
    number_of_people: cartItem.numberOfPeople,
    status: 'pending' as const,
    reservation_date: cartItem.addedAt,
    customer: state.auth.user?.id || '',
    isFromCart: true // Flag to identify cart items
  }))
  
  // Combine actual pending reservations with cart items
  const allPendingReservations = [...userReservations.filter(r => r.status === 'pending'), ...cartAsPendingReservations]
  
  // Create combined reservations list for filtering
  const combinedReservations = [
    ...enrichedReservations,
    ...cartAsPendingReservations
  ]

  // Filter reservations by status
  const filteredReservations = combinedReservations.filter(reservation => {
    if (selectedStatus === 'all') return true
    return reservation.status === selectedStatus
  })

  // Calculate statistics including cart items
  const stats = {
    pending: allPendingReservations.length,
    confirmed: userReservations.filter(r => r.status === 'confirmed').length,
    completed: userReservations.filter(r => r.status === 'completed').length,
    cancelled: userReservations.filter(r => r.status === 'cancelled').length,
    all: userReservations.length + cartItems.length
  }

  const handleStatusClick = (status: string) => {
    setSelectedStatus(status)
    setSearchParams({ status })
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'blue'
      case 'confirmed': return 'green'
      case 'completed': return 'purple'
      case 'cancelled': return 'red'
      default: return 'slate'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return t('common.pending')
      case 'confirmed': return t('common.confirmed')
      case 'completed': return t('common.completed')
      case 'cancelled': return t('common.cancelled')
      case 'all': return t('common.all')
      default: return status
    }
  }

  if (!state.auth.user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className={`card p-6 md:p-8 max-w-md w-full text-center space-y-6 ${isRTL ? 'rtl' : 'ltr'}`}>
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-r from-purple-500 to-teal-500 mx-auto grid place-items-center shadow-glow">
            <Icon name="calendar" className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
          </div>
          <div className="space-y-2">
            <h1 className="text-responsive-xl font-bold text-gradient">{t('common.signInRequired')}</h1>
            <p className="text-responsive-sm text-slate-400">{t('common.signInToViewReservations')}</p>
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
          <BackButton fallbackPath="/" />
          <div>
            <h1 className="text-responsive-2xl font-bold text-gradient">{t('common.myReservations')}</h1>
            <p className="text-responsive-sm text-slate-400 mt-1">
              {t('common.manageYourReservations')}
            </p>
          </div>
        </div>
        <NavLink to="/profile" className="btn-ghost p-3 rounded-full hover-scale">
          <Icon name="user" className="w-5 h-5 sm:w-6 sm:h-6" />
        </NavLink>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4">
        {[
          { status: 'all', icon: 'calendar' as const, label: t('common.all') },
          { status: 'pending', icon: 'clock' as const, label: t('common.pending') },
          { status: 'confirmed', icon: 'check' as const, label: t('common.confirmed') },
          { status: 'completed', icon: 'star' as const, label: t('common.completed') }
        ].map(({ status, icon, label }) => (
          <button
            key={status}
            onClick={() => handleStatusClick(status)}
            className={`card p-3 sm:p-4 text-center transition-all duration-200 hover-scale ${
              selectedStatus === status ? 'ring-2 ring-purple-500/50 shadow-glow' : ''
            }`}
          >
            <div className={`w-8 h-8 sm:w-12 sm:h-12 rounded-full bg-${getStatusColor(status)}-500/20 mx-auto mb-2 sm:mb-3 flex items-center justify-center`}>
              <Icon name={icon} className={`w-4 h-4 sm:w-6 sm:h-6 text-${getStatusColor(status)}-400`} />
            </div>
            <h3 className="font-semibold text-sm sm:text-base">{formatPersianNumber(stats[status as keyof typeof stats])}</h3>
            <p className="text-xs sm:text-sm text-slate-400">{label}</p>
          </button>
        ))}
      </div>

      {/* Reservations List */}
      <div className="space-y-6">
        {enriching ? (
          <div className="card p-6 md:p-8 text-center">
            <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-slate-400">{t('common.loading')}</p>
          </div>
        ) : filteredReservations.length === 0 ? (
          <div className="card p-6 md:p-8 text-center">
            <Icon name="calendar" className="w-12 h-12 sm:w-16 sm:h-16 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg sm:text-xl font-semibold text-slate-400 mb-2">
              {selectedStatus === 'all' 
                ? t('common.noReservationsYet')
                : t('common.noReservationsForStatus', { status: getStatusText(selectedStatus) })
              }
            </h3>
            <p className="text-responsive-sm text-slate-500 mb-6">
              {selectedStatus === 'all'
                ? t('common.startExploringEventsAndMakeFirstReservation')
                : t('common.tryDifferentStatus')
              }
            </p>
            <NavLink to="/events" className="btn-primary">
              {t('common.browseEvents')}
            </NavLink>
          </div>
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {filteredReservations.map((reservation) => (
              <div key={reservation.id} className="card p-3 sm:p-4 md:p-6">
                <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                  <div className="w-full sm:w-16 sm:h-16 md:w-20 md:h-20 rounded-lg bg-slate-800 flex-shrink-0 overflow-hidden mx-auto sm:mx-0">
                    {reservation.event.social_hub?.image_url ? (
                      <img
                        src={reservation.event.social_hub.image_url}
                        alt={reservation.event.name}
                        className="w-full h-32 sm:h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-32 sm:h-full flex items-center justify-center">
                        <Icon name="calendar" className="w-6 h-6 text-slate-500" />
                      </div>
                    )}
                  </div>
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-2">
                        <h3 className="font-semibold text-sm sm:text-base truncate">
                          {reservation.event?.name || 'Unknown Event'}
                        </h3>
                      <span className={`px-2 py-1 text-xs rounded-full self-start sm:self-center ${
                        reservation.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400' :
                        reservation.status === 'confirmed' ? 'bg-green-500/20 text-green-400' :
                        reservation.status === 'completed' ? 'bg-blue-500/20 text-blue-400' :
                        'bg-red-500/20 text-red-400'
                      }`}>
                        {reservation.event ? 
                          (() => {
                            const correctEventStatus = getCorrectEventStatus(reservation.event)
                            if (correctEventStatus === 'completed') {
                              return t('common.eventCompleted')
                            } else if (correctEventStatus === 'cancelled') {
                              return t('common.eventCancelled')
                            } else {
                              return getStatusText(reservation.status)
                            }
                          })() : 
                          getStatusText(reservation.status)
                        }
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 mb-2">
                      {reservation.event?.social_hub?.name || 'Unknown Venue'}
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs sm:text-sm text-slate-300">
                      <span>{formatPersianNumber(reservation.number_of_people)} {t('common.people')}</span>
                      <span>${formatPersianNumber((reservation.event?.price || 0) * (reservation.number_of_people || 0))}</span>
                      <span>{formatEventDate(reservation.reservation_date)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 w-full sm:w-auto">
                    {reservation.status === 'pending' && (
                      <button
                        onClick={async () => {
                          if (confirm(t('common.confirmCancelReservation'))) {
                            // Check if this is a cart item
                            if (reservation.isFromCart) {
                              // Remove from cart
                              dispatch({ type: 'remove_from_cart', cartItemId: reservation.id })
                              alert(t('common.itemRemovedFromCart'))
                            } else {
                              // Cancel actual reservation
                              try {
                                await apiClient.patch(`reservations/${reservation.id}/`, { status: 'cancelled' })
                                dispatch({ type: 'cancel_reservation', reservationId: reservation.id })
                                alert(t('common.reservationCancelled'))
                              } catch (error) {
                                console.error('Failed to cancel reservation:', error)
                                alert(t('common.failedToCancelReservation'))
                              }
                            }
                          }
                        }}
                        className="btn-ghost btn-sm w-full sm:w-auto text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      >
                        <Icon name="close" className="w-4 h-4" />
                        {reservation.isFromCart ? t('common.removeFromCart') : t('common.cancel')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

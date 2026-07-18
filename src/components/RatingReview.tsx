import { useEffect, useMemo, useState } from 'react'
import { useStore, useUserReservations } from '../state/apiStore'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../contexts/LanguageContext'
import { formatEventDate } from '../utils/solarHijriCalendar'
import { canUserRateEvent, isEventCompleted } from '../utils/eventStatusUpdater'
import { apiService } from '../services/api'
import Icon from './Icon'
import type { EventItem } from '../data/events'

interface RatingReviewProps {
  eventId?: string
  socialHubId?: string
  /** Venue-scoped events from the detail page (global store may not include them) */
  venueEvents?: EventItem[]
  onClose?: () => void
}

export default function RatingReview({ eventId, socialHubId, venueEvents, onClose }: RatingReviewProps) {
  const { state, dispatch } = useStore()
  const navigate = useNavigate()
  const { t } = useLanguage()
  const userReservations = useUserReservations()
  const [rating, setRating] = useState<number>(0)
  const [review, setReview] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedEventId, setSelectedEventId] = useState<string>('')
  const [participationError, setParticipationError] = useState<string>('')
  const [loadingReservations, setLoadingReservations] = useState(false)

  // Keep ticket ownership accurate when opening the venue rating modal
  useEffect(() => {
    if (!state.auth.user || !socialHubId || eventId) return

    let cancelled = false
    const loadReservations = async () => {
      setLoadingReservations(true)
      try {
        const data = await apiService.reservations.list({ customer_id: state.auth.user!.id }) as any
        if (!cancelled) {
          dispatch({ type: 'set_reservations', reservations: data.results || data || [] })
        }
      } catch (error) {
        console.error('Failed to load reservations for rating:', error)
      } finally {
        if (!cancelled) setLoadingReservations(false)
      }
    }

    loadReservations()
    return () => {
      cancelled = true
    }
  }, [state.auth.user?.id, socialHubId, eventId, dispatch])

  // Prefer venue-scoped events from the page; fall back to global store
  const eventsForVenue = useMemo(() => {
    if (!socialHubId) return [] as EventItem[]

    const byId = new Map<string, EventItem>()
    ;(venueEvents || []).forEach(event => {
      if (event?.id) byId.set(String(event.id), event)
    })
    state.events.forEach(event => {
      if (event?.id && !byId.has(String(event.id))) {
        byId.set(String(event.id), event)
      }
    })

    return Array.from(byId.values()).filter(event => event.social_hub?.id === socialHubId)
  }, [socialHubId, venueEvents, state.events])

  // Always show every completed event for this venue
  const completedEvents = useMemo(() => {
    const completed = eventsForVenue.filter(event => isEventCompleted(event as any))

    return completed.sort((a, b) => {
      const aCanRate = canUserRateEvent(a as any, userReservations)
      const bCanRate = canUserRateEvent(b as any, userReservations)
      if (aCanRate !== bCanRate) return aCanRate ? -1 : 1

      const aTime = new Date(a.start_time || a.date || 0).getTime()
      const bTime = new Date(b.start_time || b.date || 0).getTime()
      return bTime - aTime
    })
  }, [eventsForVenue, userReservations])

  const rateableEvents = useMemo(
    () => completedEvents.filter(event => canUserRateEvent(event as any, userReservations)),
    [completedEvents, userReservations]
  )

  const selectedEvent = completedEvents.find(event => event.id === selectedEventId)
  const canRateSelectedEvent = selectedEvent
    ? canUserRateEvent(selectedEvent as any, userReservations)
    : false

  // Drop selection if it becomes invalid after reservations refresh
  useEffect(() => {
    if (selectedEventId && !canRateSelectedEvent) {
      setSelectedEventId('')
    }
  }, [selectedEventId, canRateSelectedEvent])

  const handleSelectEvent = (event: EventItem) => {
    if (!canUserRateEvent(event as any, userReservations)) {
      setParticipationError(t('pages.reviews.ticketRequiredToRate'))
      return
    }
    setSelectedEventId(event.id)
    setParticipationError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validate rating
    if (!rating || rating === 0 || rating < 1 || rating > 5) {
      dispatch({
        type: 'show_notification',
        message: 'لطفاً امتیازی بین 1 تا 5 انتخاب کنید',
        notificationType: 'error'
      })
      return
    }

    // For venue ratings, require a purchased completed event
    if (socialHubId && !eventId) {
      if (!selectedEventId) {
        setParticipationError(t('pages.reviews.selectCompletedEvent'))
        return
      }
      if (!canRateSelectedEvent) {
        setParticipationError(t('pages.reviews.ticketRequiredToRate'))
        return
      }
    }

    setParticipationError('')
    setIsSubmitting(true)
    
    try {
      const targetEventId = eventId || selectedEventId
      if (!targetEventId) {
        dispatch({
          type: 'show_notification',
          message: t('pages.reviews.selectCompletedEvent'),
          notificationType: 'error'
        })
        setIsSubmitting(false)
        return
      }

      const validRating = Math.max(1, Math.min(5, Math.round(rating)))
      
      const ratingData = {
        rating: validRating,
        customer: state.auth.user!.id,
        event: targetEventId,
        ...(socialHubId && { social_hub: socialHubId })
      }
      
      const newRating = await apiService.ratings.create(ratingData)
      dispatch({ type: 'add_rating', rating: newRating })

      if (review.trim()) {
        const commentData = {
          comment: review.trim(),
          customer: state.auth.user!.id,
          event: targetEventId,
          ...(socialHubId && { social_hub: socialHubId })
        }
        
        const newComment = await apiService.comments.create(commentData)
        dispatch({ type: 'add_comment', comment: newComment })
      }

      if (socialHubId) {
        try {
          const updatedHub = await apiService.socialHubs.get(socialHubId)
          dispatch({ type: 'update_social_hub', socialHub: updatedHub })
        } catch (error) {
          console.error('Failed to refresh social hub after rating:', error)
        }
      }

      setRating(0)
      setReview('')
      
      if (onClose) {
        onClose()
      }
    } catch (error: any) {
      console.error('Error submitting review:', error)
      console.error('Error details:', error.response?.data)
      
      let errorMessage = error.message || t('pages.reviews.submitFailed')
      
      if (error.response?.data) {
        const errorData = error.response.data
        
        if (errorData.rating) {
          errorMessage = Array.isArray(errorData.rating) ? errorData.rating[0] : errorData.rating
        } else if (errorData.event) {
          errorMessage = Array.isArray(errorData.event) ? errorData.event[0] : errorData.event
        } else if (errorData.customer) {
          errorMessage = Array.isArray(errorData.customer) ? errorData.customer[0] : errorData.customer
        } else if (errorData.non_field_errors) {
          errorMessage = Array.isArray(errorData.non_field_errors) 
            ? errorData.non_field_errors.join(', ') 
            : errorData.non_field_errors
        } else if (errorData.detail) {
          errorMessage = errorData.detail
        } else if (errorData.error) {
          errorMessage = errorData.error
        }
        
        if (typeof errorMessage === 'string' && errorMessage.includes('حضور نداشتید')) {
          errorMessage = t('pages.reviews.ticketRequiredToRate')
        }
      }
      
      dispatch({
        type: 'show_notification',
        message: errorMessage,
        notificationType: 'error'
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!state.auth.user) {
    return (
      <div className="card p-6 text-center">
        <Icon name="user" className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-slate-400 mb-2">{t('pages.reviews.profileRequired')}</h3>
        <p className="text-responsive-sm text-slate-500 mb-6">
          {t('pages.reviews.profileRequiredMessage')}
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={onClose}
            className="btn-ghost px-6 py-2 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700 transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={() => {
              const currentUrl = window.location.pathname
              dispatch({ type: 'set_redirect_url', url: currentUrl })
              navigate('/login')
            }}
            className="btn-primary px-6 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white transition-colors"
          >
            {t('common.ok')}
          </button>
        </div>
      </div>
    )
  }

  const needsEventPicker = Boolean(socialHubId && !eventId)
  const canSubmit =
    rating > 0 &&
    !isSubmitting &&
    !loadingReservations &&
    (!needsEventPicker || (canRateSelectedEvent && rateableEvents.length > 0))

  return (
    <div className="card p-4 md:p-6 max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">{t('pages.reviews.leaveReview')}</h3>
        {onClose && (
          <button
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-slate-700/80 hover:bg-slate-600/80 text-slate-300 hover:text-white transition-all duration-200 hover:scale-105 border border-slate-600/50 hover:border-slate-500"
            aria-label="Close modal"
          >
            <span className="text-lg font-bold">×</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {needsEventPicker && (
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('pages.reviews.selectCompletedEventLabel')}
            </label>

            {loadingReservations ? (
              <div className="text-slate-400 text-sm py-2">
                {t('common.loading') || 'Loading...'}
              </div>
            ) : completedEvents.length === 0 ? (
              <p className="text-slate-400 text-sm">{t('pages.reviews.noCompletedEvents')}</p>
            ) : (
              <select
                value={selectedEventId}
                onChange={(e) => {
                  const event = completedEvents.find(item => item.id === e.target.value)
                  if (!event) {
                    setSelectedEventId('')
                    setParticipationError('')
                    return
                  }
                  handleSelectEvent(event)
                }}
                className="w-full p-3 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                required
              >
                <option value="">{t('pages.reviews.selectCompletedEvent')}</option>
                {completedEvents.map(event => {
                  const canRate = canUserRateEvent(event as any, userReservations)
                  return (
                    <option
                      key={event.id}
                      value={event.id}
                      disabled={!canRate}
                    >
                      {canRate ? '✓ ' : '✕ '}
                      {event.name} — {formatEventDate(event.date)}
                      {canRate
                        ? ` (${t('pages.reviews.ticketPurchased')})`
                        : ` (${t('pages.reviews.noTicketPurchased')})`}
                    </option>
                  )
                })}
              </select>
            )}

            {participationError && (
              <p className="text-red-400 text-sm mt-2">{participationError}</p>
            )}

            {completedEvents.length > 0 && rateableEvents.length === 0 && !loadingReservations && (
              <p className="text-slate-400 text-xs mt-2">
                {t('pages.reviews.noPurchasedCompletedEvents')}
              </p>
            )}
          </div>
        )}

        {/* Rating */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            {t('pages.reviews.ratingRequired')}
          </label>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map(star => (
              <button
                key={star}
                type="button"
                disabled={needsEventPicker && !canRateSelectedEvent}
                onClick={() => setRating(star)}
                className={`transition-colors ${
                  needsEventPicker && !canRateSelectedEvent
                    ? 'text-slate-700 cursor-not-allowed'
                    : star <= rating
                      ? 'text-yellow-400 hover:text-yellow-300'
                      : 'text-slate-600 hover:text-slate-400'
                }`}
              >
                <Icon name="star" className="w-6 h-6 fill-current" />
              </button>
            ))}
            {rating > 0 && (
              <span className="text-sm text-slate-400 ml-2">
                {rating} {rating !== 1 ? t('pages.reviews.stars') : t('pages.reviews.star')}
              </span>
            )}
          </div>
        </div>

        {/* Review Text */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            {t('pages.reviews.reviewOptional')}
          </label>
          <textarea
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder={t('pages.reviews.shareExperience')}
            disabled={needsEventPicker && !canRateSelectedEvent}
            className="w-full p-3 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none disabled:opacity-50 disabled:cursor-not-allowed"
            rows={4}
            maxLength={500}
          />
          <div className="text-xs text-slate-400 mt-1">
            {review.length}/500 {t('pages.reviews.characterCount')}
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={!canSubmit}
          className={`w-full py-2 px-4 rounded-lg font-medium transition-all duration-200 ${
            !canSubmit
              ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
              : 'bg-purple-600 hover:bg-purple-700 text-white hover-scale'
          }`}
        >
          {isSubmitting ? (
            <div className="flex items-center justify-center gap-2">
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              {t('pages.reviews.submitting')}
            </div>
          ) : (
            t('pages.reviews.submitReview')
          )}
        </button>
      </form>
    </div>
  )
}

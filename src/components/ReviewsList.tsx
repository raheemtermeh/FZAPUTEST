import { useStore } from '../state/apiStore'
import Icon from './Icon'
import type { Comment, Rating } from '../data/events'
import { useLanguage } from '../contexts/LanguageContext'
import { formatSolarHijriDate } from '../utils/solarHijriCalendar'

interface ReviewsListProps {
  eventId?: string
  socialHubId?: string
}

export default function ReviewsList({ eventId, socialHubId }: ReviewsListProps) {
  const { state } = useStore()
  const { t } = useLanguage()
  
  // Get venue data if socialHubId is provided
  const venue = socialHubId ? state.socialHubs.find(h => h.id === socialHubId) : null
  
  // Filter reviews for this event or social hub
  const reviews = state.comments.filter(comment => {
    const matchesEvent = eventId && (comment.event?.id === eventId || comment.event === eventId)
    const matchesSocialHub = socialHubId && (comment.social_hub?.id === socialHubId || comment.social_hub === socialHubId)
    return matchesEvent || matchesSocialHub
  })

  // Get ratings for this event or social hub
  const ratings = state.ratings.filter(rating =>
    (eventId && rating.event?.id === eventId) ||
    (socialHubId && rating.social_hub?.id === socialHubId)
  )

  // Use venue's average rating if available, otherwise calculate from individual ratings
  const averageRating = venue?.average_rating || (ratings.length > 0 
    ? ratings.reduce((sum, rating) => sum + rating.rating, 0) / ratings.length 
    : 0)

  const ratingCounts = [5, 4, 3, 2, 1].map(star => 
    ratings.filter(rating => rating.rating === star).length
  )

  if (reviews.length === 0 && ratings.length === 0) {
    return (
      <div className="card p-6 text-center">
        <Icon name="star" className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-slate-400 mb-2">{t('pages.reviews.noReviewsYet')}</h3>
        <p className="text-responsive-sm text-slate-500">
          {t('pages.reviews.beFirstToShare')}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Rating Summary */}
      {ratings.length > 0 && (
        <div className="card p-4 md:p-6">
          <div className="flex items-center gap-4 mb-4">
            <div className="text-center">
              <div className="text-3xl font-bold text-gradient">{averageRating.toFixed(1)}</div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map(star => (
                  <Icon
                    key={star}
                    name="star"
                    className={`w-4 h-4 ${
                      star <= Math.round(averageRating) 
                        ? 'text-yellow-400 fill-current' 
                        : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
              <div className="text-sm text-slate-400 mt-1">
                {t('pages.reviews.basedOnRatings').replace('{count}', (venue?.ratings_count || ratings.length).toString()).replace('{plural}', (venue?.ratings_count || ratings.length) !== 1 ? 's' : '')}
              </div>
            </div>
            
            <div className="flex-1 space-y-2">
              {[5, 4, 3, 2, 1].map((star, index) => {
                const count = ratingCounts[index]
                const totalRatings = venue?.ratings_count || ratings.length
                const percentage = totalRatings > 0 ? (count / totalRatings) * 100 : 0
                
                return (
                  <div key={star} className="flex items-center gap-2">
                    <span className="text-sm text-slate-300 w-6">{star}</span>
                    <Icon name="star" className="w-3 h-3 text-yellow-400 fill-current" />
                    <div className="flex-1 bg-slate-700 rounded-full h-2">
                      <div
                        className="bg-yellow-400 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="text-sm text-slate-400 w-8">{count}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Reviews List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">{t('pages.reviews.reviewsCount').replace('{count}', reviews.length.toString())}</h3>
        </div>
        
        {reviews.length === 0 ? (
          <div className="card p-6 text-center">
            <Icon name="message-circle" className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-400 mb-2">{t('pages.reviews.noWrittenReviewsYet')}</h3>
            <p className="text-responsive-sm text-slate-500">
              {t('pages.reviews.shareYourThoughts')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => (
              <div key={review.id} className="card p-4 md:p-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-r from-purple-500 to-teal-500 flex items-center justify-center flex-shrink-0">
                    <span className="text-white text-sm font-semibold">
                      {review.customer?.username?.[0]?.toUpperCase() || 'U'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="font-semibold text-responsive-base">
                        {review.customer?.username || t('pages.reviews.anonymous')}
                      </h4>
                      <span className="text-responsive-sm text-slate-400">
                        {formatSolarHijriDate(review.created_at, 'YYYY/MM/DD')}
                      </span>
                    </div>
                    <p className="text-responsive-sm text-slate-300 leading-relaxed">
                      {review.comment}
                    </p>
                    
                    {/* Event tag */}
                    {review.event && (
                      <div className="mt-2">
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-900/30 text-blue-300 border border-blue-700/50">
                          {review.event.name}
                        </span>
                      </div>
                    )}
                    
                    {review.rating && (
                      <div className="flex items-center gap-1 mt-2">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Icon
                            key={star}
                            name="star"
                            className={`w-3 h-3 ${
                              star <= review.rating! 
                                ? 'text-yellow-400 fill-current' 
                                : 'text-slate-600'
                            }`}
                          />
                        ))}
                        <span className="text-xs text-slate-400 ml-1">
                          {review.rating}/5
                        </span>
                      </div>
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
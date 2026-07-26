import { NavLink, useNavigate } from 'react-router-dom'
import { useState, useMemo } from 'react'
import { useStore } from '../state/apiStore'
import { useLanguage } from '../contexts/LanguageContext'
import { formatPersianNumber, formatNumber } from '../utils/persianNumbers'
import { toggleFavoriteWithBackend } from '../utils/favoriteUtils'
import { handleImageErrorWithRetry, getDefaultVenueImage } from '../utils/imageRetry'
import { normalizeImageUrl } from '../utils/capacitorImageUtils'
import { isTicketSalesClosed, isEventSoldOut } from '../utils/eventStatusUpdater'
import Icon from './Icon'
import SignInPopup from './SignInPopup'
import type { SocialHub } from '../services/api'

interface SocialHubCardProps {
  hub: SocialHub
  variant?: 'default' | 'compact' | 'featured'
}

export default function SocialHubCard({ hub, variant = 'default' }: SocialHubCardProps) {
  const { state, dispatch } = useStore()
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const [showSignInPopup, setShowSignInPopup] = useState(false)
  
  // Add null check for hub
  if (!hub || !hub.id) {
    return null
  }
  
  const isFavorite = state.favorites.includes(hub.id)
  const isInactive = hub.is_active === false

  // Calculate count of events with tickets available (not ended, not sold out)
  const eventsWithTicketsAvailable = useMemo(() => {
    if (!state.events || !Array.isArray(state.events)) {
      return 0
    }
    
    return state.events.filter(event => {
      // Check if event belongs to this venue
      if (event.social_hub?.id !== hub.id) {
        return false
      }
      
      // Check if tickets are available (not sold out and ticket sales not closed)
      return !isEventSoldOut(event) && !isTicketSalesClosed(event)
    }).length
  }, [state.events, hub.id])

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (isInactive) return

    // Check if user is authenticated
    if (!state.auth.user || !state.auth.isLoggedIn) {
      setShowSignInPopup(true)
      return
    }
    
    const accessToken = localStorage.getItem('access_token');
    if (!accessToken) {
      console.error('No access token found');
      return;
    }

    await toggleFavoriteWithBackend({
      socialHubId: hub.id,
      userId: state.auth.user?.id || '',
      accessToken,
      dispatch,
      navigate,
      state
    });
  }

  if (variant === 'compact') {
    const compactInner = (
      <div className="flex gap-3 sm:gap-4 relative">
        {isInactive && (
          <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-black/55 pointer-events-none">
            <span className="px-2.5 py-1 rounded-lg bg-red-500/90 text-white text-xs font-semibold">
              {t('pages.venueDetail.callSupport')}
            </span>
          </div>
        )}
        <div className="relative flex-shrink-0">
          <img
            src={normalizeImageUrl(hub.image_url || hub.gallery_images?.[0] || getDefaultVenueImage(hub.id))}
            className="w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 lg:w-32 lg:h-32 object-cover rounded-lg transition-transform duration-200 group-hover:scale-105"
            alt={hub.name}
            data-original-src={hub.image_url || hub.gallery_images?.[0] || getDefaultVenueImage(hub.id)}
            onError={(e) => {
              const target = e.currentTarget
              if (!target.src.includes('placeholder-venue')) {
                target.src = getDefaultVenueImage(hub.id)
              }
            }}
          />
          {!isInactive && (
            <button
              onClick={handleToggleFavorite}
              className={`absolute top-2 right-2 p-1.5 rounded-full transition-all duration-200 ${
                isFavorite
                  ? 'bg-red-500 text-white shadow-glow-pink'
                  : 'bg-black/60 text-white hover:bg-red-500/80'
              }`}
            >
              <Icon name="heart" className={`w-3 h-3 sm:w-4 sm:h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-2 sm:space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-responsive-base line-clamp-2 group-hover:text-purple-400 transition-colors">
              {hub.name}
            </h3>
            <div className="flex items-center gap-1 text-xs sm:text-sm">
              <Icon name="star" className="w-3 h-3 sm:w-4 sm:h-4 text-yellow-400 fill-current" />
              <span className="text-slate-300">
                {hub.average_rating ? formatNumber(hub.average_rating, language, 1) : 'N/A'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 text-slate-400 text-responsive-sm">
            <Icon name="location" className="w-3 h-3 sm:w-4 sm:h-4" />
            <span className="line-clamp-1">{hub.address}</span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-slate-700/50">
            <span className="text-responsive-sm text-slate-300">
              {formatNumber(eventsWithTicketsAvailable, language)} {t('common.events')}
            </span>
            <span className="text-responsive-sm text-green-400 font-medium">{hub.owner.name}</span>
          </div>
        </div>
      </div>
    )

    return (
      <>
        {isInactive ? (
          <div className="block card-compact opacity-70 cursor-not-allowed">{compactInner}</div>
        ) : (
          <NavLink
            to={`/venue/${hub.id}`}
            className="block card-compact hover:bg-slate-800/60 transition-all duration-300 group hover-lift"
          >
            {compactInner}
          </NavLink>
        )}
        <SignInPopup
          isOpen={showSignInPopup}
          onClose={() => setShowSignInPopup(false)}
          redirectUrl={window.location.pathname + window.location.search}
        />
      </>
    )
  }

  if (variant === 'featured') {
    const featuredInner = (
      <>
        <div className="relative">
          {isInactive && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-t-xl bg-black/55 pointer-events-none">
              <span className="px-3 py-1.5 rounded-lg bg-red-500/90 text-white text-sm font-semibold">
                {t('pages.venueDetail.callSupport')}
              </span>
            </div>
          )}
          <div className="w-full aspect-[16/9] overflow-hidden rounded-t-xl">
            <img
              src={normalizeImageUrl(hub.image_url || hub.gallery_images?.[0] || getDefaultVenueImage(hub.id))}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              alt={hub.name}
              data-original-src={hub.image_url || hub.gallery_images?.[0] || getDefaultVenueImage(hub.id)}
              onError={(e) => {
                handleImageErrorWithRetry(e, 2, 500)
              }}
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent rounded-t-xl" />
          {!isInactive && (
            <button
              onClick={handleToggleFavorite}
              className={`absolute top-4 right-4 p-2 rounded-full transition-all duration-200 ${
                isFavorite
                  ? 'bg-red-500 text-white shadow-glow-pink'
                  : 'bg-black/60 text-white hover:bg-red-500/80'
              }`}
            >
              <Icon name="heart" className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
          <div className="absolute bottom-4 left-4 right-4">
            <h3 className="text-xl sm:text-2xl font-bold text-white mb-2 group-hover:text-purple-400 transition-colors">
              {hub.name}
            </h3>
            <div className="flex items-center gap-2 text-white/80 text-sm">
              <Icon name="location" className="w-4 h-4" />
              <span className="line-clamp-1">{hub.address}</span>
            </div>
          </div>
        </div>
        <div className="p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1">
              <Icon name="star" className="w-4 h-4 text-yellow-400 fill-current" />
              <span className="text-slate-300 font-medium">
                {hub.average_rating && hub.average_rating > 0 ? formatNumber(hub.average_rating, language, 1) : ''}
              </span>
            </div>
            <span className="text-green-400 font-medium text-sm">{hub.owner.name}</span>
          </div>
          <p className="text-slate-400 text-responsive-sm line-clamp-2 mb-4">
            {hub.description || 'No description available'}
          </p>
          <div className="flex items-center justify-between">
            <span className="text-responsive-sm text-slate-300">
              {formatNumber(eventsWithTicketsAvailable, language)} {t('common.eventsAvailable')}
            </span>
            {!isInactive && (
              <div className="flex items-center gap-1 text-purple-400 text-sm font-medium">
                <span>{t('common.viewDetail')}</span>
                <Icon name="arrow-right" className="w-4 h-4" />
              </div>
            )}
          </div>
        </div>
      </>
    )

    return (
      <>
        {isInactive ? (
          <div className="block card-featured opacity-70 cursor-not-allowed">{featuredInner}</div>
        ) : (
          <NavLink
            to={`/venue/${hub.id}`}
            className="block card-featured hover:bg-slate-800/60 transition-all duration-300 group hover-lift"
          >
            {featuredInner}
          </NavLink>
        )}
        <SignInPopup
          isOpen={showSignInPopup}
          onClose={() => setShowSignInPopup(false)}
          redirectUrl={window.location.pathname + window.location.search}
        />
      </>
    )
  }

  // Default variant
  const defaultInner = (
    <>
      <div className="relative">
        {isInactive && (
          <div className="absolute inset-0 z-20 flex items-center justify-center rounded-t-xl bg-black/55 pointer-events-none">
            <span className="px-3 py-1.5 rounded-lg bg-red-500/90 text-white text-sm font-semibold">
              {t('pages.venueDetail.callSupport')}
            </span>
          </div>
        )}
        <div className="w-full h-40 sm:h-48 overflow-hidden rounded-t-xl">
          <img
            src={normalizeImageUrl(hub.image_url || hub.gallery_images?.[0] || getDefaultVenueImage(hub.id))}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
            alt={hub.name}
            data-original-src={hub.image_url || hub.gallery_images?.[0] || getDefaultVenueImage(hub.id)}
            onError={(e) => {
              const target = e.currentTarget
              if (!target.src.includes('placeholder-venue')) {
                target.src = getDefaultVenueImage(hub.id)
              }
            }}
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent rounded-t-xl pointer-events-none" />
        {!isInactive && (
          <button
            onClick={handleToggleFavorite}
            className={`absolute top-3 right-3 p-1.5 rounded-full transition-all duration-200 ${
              isFavorite
                ? 'bg-red-500 text-white shadow-glow-pink'
                : 'bg-black/60 text-white hover:bg-red-500/80'
            }`}
          >
            <Icon name="heart" className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        )}
        <div className="absolute bottom-3 left-3 right-3">
          <h3 className="text-lg sm:text-xl font-bold text-white mb-1 group-hover:text-purple-400 transition-colors">
            {hub.name}
          </h3>
          <div className="flex items-center gap-1 text-white/80 text-sm">
            <Icon name="location" className="w-3 h-3 sm:w-4 sm:h-4" />
            <span className="line-clamp-1">{hub.address}</span>
          </div>
        </div>
      </div>
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1">
            <Icon name="star" className="w-4 h-4 text-yellow-400 fill-current" />
            <span className="text-slate-300 font-medium">
              {hub.average_rating && hub.average_rating > 0 ? formatNumber(hub.average_rating, language, 1) : ''}
            </span>
          </div>
          <span className="text-green-400 font-medium text-sm">{hub.owner.name}</span>
        </div>
        <p className="text-slate-400 text-responsive-sm line-clamp-2 mb-4">
          {hub.description || 'No description available'}
        </p>
        <div className="flex items-center justify-between">
          <span className="text-responsive-sm text-slate-300">
            {formatNumber(eventsWithTicketsAvailable, language)} {t('common.events')}
          </span>
          {!isInactive && (
            <div className="flex items-center gap-1 text-purple-400 text-sm font-medium">
              <span>{t('common.viewDetail')}</span>
              <Icon name="arrow-right" className="w-4 h-4" />
            </div>
          )}
        </div>
      </div>
    </>
  )

  return (
    <>
      {isInactive ? (
        <div className="block card opacity-70 cursor-not-allowed">{defaultInner}</div>
      ) : (
        <NavLink
          to={`/venue/${hub.id}`}
          className="block card hover:bg-slate-800/60 transition-all duration-300 group hover-lift"
        >
          {defaultInner}
        </NavLink>
      )}
      <SignInPopup
        isOpen={showSignInPopup}
        onClose={() => setShowSignInPopup(false)}
        redirectUrl={window.location.pathname + window.location.search}
      />
    </>
  )
}

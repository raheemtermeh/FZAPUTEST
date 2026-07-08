import { Outlet, NavLink } from 'react-router-dom'
import { useEffect, useState, useCallback, useRef } from 'react'
import Icon from '../components/Icon'
import { useLanguage } from '../contexts/LanguageContext'
import { useStore, useCart } from '../state/apiStore'
import ScrollToTop from '../components/ScrollToTop'
import { apiService } from '../services/api'
import { getAvatarUrl } from '../utils/avatarUtils'
import { useElementHeight } from './layout'
import { useKeyboardVisible } from '../hooks/useKeyboardVisible'

function TabLink({ to, label, icon }: { to: string; label: string; icon: string }) {
  const { t } = useLanguage()
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex flex-col items-center justify-center gap-1 px-2 sm:px-3 py-2 rounded-xl transition-all duration-200 ${isActive
          ? 'text-white bg-gradient-to-r from-purple-500/20 to-teal-500/20 shadow-glow'
          : 'text-slate-400 hover:text-slate-300 hover:bg-slate-800/40'
        }`
      }
    >
      <span className="text-lg sm:text-xl leading-none text-center">{icon}</span>
      <span className="text-xs sm:text-sm font-medium leading-tight text-center">{t(label)}</span>
    </NavLink>
  )
}

// Cache for unread count to prevent excessive API calls
let unreadCountCache: { value: number; timestamp: number } | null = null
const CACHE_DURATION = 30000 // 30 seconds

export default function AppLayout() {
  const { t, isRTL } = useLanguage()
  const { state } = useStore()
  const cartItems = useCart()
  const cartCount = cartItems.length
  const [unreadCount, setUnreadCount] = useState(0)
  const [installPromptEvent, setInstallPromptEvent] = useState<any | null>(null)
  const [isAppInstalled, setIsAppInstalled] = useState(false)
  const userIdRef = useRef<string | number | undefined>(undefined)
  const intervalRef = useRef<number | null>(null)
  const lastFetchRef = useRef<number>(0)
  const inFlightRef = useRef(false)
  const headerRef = useRef<HTMLElement | null>(null)
  const footerRef = useRef<HTMLElement | null>(null)
  const headerHeight = useElementHeight(headerRef)
  const footerHeight = useElementHeight(footerRef)
  const isKeyboardVisible = useKeyboardVisible()

  const fetchUnreadCount = useCallback(async () => {
    try {
      const now = Date.now()

      // Prevent overlapping requests
      if (inFlightRef.current) return

      // Throttle: skip if last fetch within CACHE_DURATION
      if (now - lastFetchRef.current < CACHE_DURATION) {
        if (unreadCountCache) {
          setUnreadCount(prev => (prev !== unreadCountCache.value ? unreadCountCache.value : prev))
        }
        return
      }

      // Use cache if fresh
      if (unreadCountCache && now - unreadCountCache.timestamp < CACHE_DURATION) {
        setUnreadCount(prev => (prev !== unreadCountCache.value ? unreadCountCache.value : prev))
        lastFetchRef.current = now
        return
      }

      inFlightRef.current = true
      lastFetchRef.current = now

      const data = await apiService.support.tickets.getUnreadCount()
      const newCount = data.unread_count || 0

      unreadCountCache = { value: newCount, timestamp: now }
      setUnreadCount(prev => (prev !== newCount ? newCount : prev))
    } catch (err) {
      console.error('Error fetching unread count:', err)
    } finally {
      inFlightRef.current = false
    }
  }, [])

  useEffect(() => {
    const currentUserId = state.auth.user?.id

    if (state.auth.isLoggedIn && currentUserId) {
      // Avoid duplicate intervals on same user
      if (userIdRef.current !== currentUserId) {
        userIdRef.current = currentUserId

        // Clear previous interval if any
        if (intervalRef.current) {
          clearInterval(intervalRef.current)
        }

        fetchUnreadCount()
      }
    } else {
      // Logout: clear interval and reset count/cache
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      userIdRef.current = undefined
      unreadCountCache = null
      setUnreadCount(0)
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [state.auth.isLoggedIn, state.auth.user?.id, fetchUnreadCount])

  // Handle PWA install prompt
  useEffect(() => {
    const handleBeforeInstallPrompt = (event: any) => {
      event.preventDefault()
      setInstallPromptEvent(event)
    }

    const handleAppInstalled = () => {
      setIsAppInstalled(true)
      setInstallPromptEvent(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!installPromptEvent) return
    installPromptEvent.prompt()
    const choiceResult = await installPromptEvent.userChoice
    if (choiceResult.outcome === 'accepted') {
      setInstallPromptEvent(null)
    }
  }

  useEffect(() => {
    const rootStyle = document.documentElement.style
    rootStyle.setProperty('--app-header-height', `${headerHeight}px`)
    rootStyle.setProperty(
      '--app-footer-height',
      isKeyboardVisible ? '0px' : `${footerHeight}px`,
    )
    rootStyle.setProperty('--app-keyboard-visible', isKeyboardVisible ? '1' : '0')
  }, [headerHeight, footerHeight, isKeyboardVisible])

  return (
    <div className={`min-h-dvh w-full relative flex flex-col ${isRTL ? 'rtl' : 'ltr'}`}>
      <ScrollToTop />
      {/* Header */}
      <header ref={headerRef} className="header-safe-top px-3 sm:px-4 md:px-6 pb-2 sm:pb-3 sticky top-0 z-20">
        <div className="glass-card px-3 sm:px-4 md:px-6 py-2 sm:py-3 flex items-center justify-between">
          {/* Left side - Reservation Cart and Filter */}
          <div className={`flex items-center gap-1 sm:gap-2 md:gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
            <NavLink
              to="/cart"
              className="chip inline-flex items-center gap-1 text-xs sm:text-sm hover:scale-105 transition-transform relative"
            >
              <Icon name="cart" className="w-3 h-3 sm:w-4 sm:h-4" />
              <span className="hidden xs:inline">{t('common.myCart') || 'Cart'}</span>
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-purple-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                  {cartCount > 9 ? '9+' : cartCount}
                </span>
              )}
            </NavLink>
            <NavLink
              to="/filters"
              className="chip inline-flex items-center gap-1 text-xs sm:text-sm hover:scale-105 transition-transform"
            >
              <Icon name="filter" className="w-3 h-3 sm:w-4 sm:h-4" />
              <span className="hidden xs:inline">{t('common.filters')}</span>
            </NavLink>
          </div>

          {/* Center - Logo */}
          <div className="flex items-center">
            <img
              src="/logo.png"
              alt="Funzone"
              className="h-8 sm:h-10 md:h-12 lg:h-14 w-auto object-contain"
            />
          </div>

          {/* Right side - Install PWA, Wallet and Login/Profile */}
          <div className={`flex items-center gap-1 sm:gap-2 md:gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
            {!isAppInstalled && installPromptEvent && (
              <button
                onClick={handleInstallClick}
                className="hidden xs:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 text-white text-xs sm:text-sm font-semibold shadow-glow hover:scale-105 transition-transform"
              >
                <span>⬇️</span>
                <span> {t('common.install')} </span>
              </button>
            )}
            {state.auth.isLoggedIn && (
              <NavLink
                to="/wallet"
                className="chip inline-flex items-center gap-1 text-xs sm:text-sm hover:scale-105 transition-transform"
              >
                <Icon name="wallet" className="w-3 h-3 sm:w-4 sm:h-4" />
                <span className="hidden xs:inline">{t('wallet.wallet')}</span>
              </NavLink>
            )}
            {state.auth.isLoggedIn ? (
              <NavLink
                to="/profile"
                className="chip inline-flex items-center gap-1 text-xs sm:text-sm hover:scale-105 transition-transform relative"
              >
                {state.auth.user?.avatar ? (
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full overflow-hidden border-2 border-purple-500/50 flex-shrink-0">
                    <img 
                      src={getAvatarUrl(state.auth.user.avatar) || ''} 
                      alt={state.auth.user?.f_name || 'Profile'} 
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement
                        target.style.display = 'none'
                        const parent = target.parentElement
                        if (parent) {
                          const fallback = document.createElement('div')
                          fallback.className = 'w-full h-full bg-gradient-to-r from-purple-500 to-teal-500 flex items-center justify-center'
                          const icon = document.createElement('span')
                          icon.className = 'text-white text-xs font-bold'
                          icon.textContent = state.auth.user?.f_name?.[0]?.toUpperCase() || 'U'
                          fallback.appendChild(icon)
                          parent.appendChild(fallback)
                        }
                      }}
                    />
                  </div>
                ) : (
                  <Icon name="user" className="w-3 h-3 sm:w-4 sm:h-4"/> 
                )}
                <span className="hidden xs:inline">{state.auth.user?.f_name || t('common.profile')}</span>
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 rounded-full w-2 h-2"></span>
                )}
              </NavLink>
            ) : (
              <NavLink
                to="/login"
                className="chip inline-flex items-center gap-1 text-xs sm:text-sm hover:scale-105 transition-transform"
              >
                <Icon name="login" className="w-3 h-3 sm:w-4 sm:h-4" />
                <span className="hidden xs:inline">{t('common.login')}</span>
              </NavLink>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="app-main-safe-bottom flex-1 px-3 sm:px-4 md:px-6">
        <Outlet />
      </main>

      {/* Bottom Navigation */}
      <nav
        ref={footerRef}
        aria-hidden={isKeyboardVisible}
        className={`fixed bottom-0 left-0 right-0 z-30 flex justify-center px-4 sm:px-6 nav-safe-bottom transition-opacity duration-150 ${
          isKeyboardVisible ? 'opacity-0 pointer-events-none invisible' : ''
        }`}
      >
        <div className="w-full">
          <div className="glass-card px-2 sm:px-3 py-2 m-2 sm:m-3">
            <div className="grid grid-cols-5 gap-1 sm:gap-2">
              <TabLink to="/" label="navigation.home" icon="🏠" />
              <TabLink to="/venues" label="navigation.venues" icon="🏢" />
              <TabLink to="/events" label="navigation.events" icon="🎉" />
              <TabLink to="/map" label="navigation.map" icon="🗺️" />
              <TabLink to="/reservations" label="navigation.myReservations" icon="📅" />
            </div>
          </div>
        </div>
      </nav>

      {/* Responsive Background Elements */}
      <div className="fixed inset-0 -z-10 overflow-hidden">
        {/* Gradient Orbs */}
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500/20 rounded-full blur-3xl animate-pulse-slow"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-teal-500/20 rounded-full blur-3xl animate-pulse-slow animation-delay-1000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-pink-500/10 rounded-full blur-3xl animate-pulse-slow animation-delay-2000"></div>
      </div>
    </div>
  )
}

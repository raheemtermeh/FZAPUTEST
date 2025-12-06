import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../contexts/LanguageContext'
import { SocialHub } from '../services/api'
import { useSocialHubsMap } from '../hooks/useSocialHubsMap'
import { useStore } from '../state/apiStore'
import MapComponent from '../components/MapComponent'
import Icon from '../components/Icon'
import BackButton from '../components/BackButton'
import { formatPersianNumber } from '../utils/persianNumbers'

interface MapPageProps {
  className?: string
}

export default function MapPage({ className = '' }: MapPageProps) {
  const { t, isRTL } = useLanguage()
  const navigate = useNavigate()
  const { state } = useStore()
  
  const { socialHubs, loading, error, refetch } = useSocialHubsMap()
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null)
  const [mapCenter, setMapCenter] = useState<[number, number]>([35.6892, 51.3890]) // Default to Tehran
  const [mapZoom, setMapZoom] = useState(13)
  const [isClient, setIsClient] = useState(false)
  const [showLocationPrompt, setShowLocationPrompt] = useState(false)
  const [locationPermission, setLocationPermission] = useState<'prompt' | 'granted' | 'denied' | 'unsupported'>('prompt')
  const [isRequestingLocation, setIsRequestingLocation] = useState(false)

  // Ensure component only renders on client side
  useEffect(() => {
    setIsClient(true)
  }, [])

  // Function to request user location
  const requestUserLocation = useCallback(() => {
    if (!navigator.geolocation) {
      console.warn('Geolocation is not supported by this browser')
      return
    }

    setIsRequestingLocation(true)
    setShowLocationPrompt(false)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        const userPos: [number, number] = [latitude, longitude]
        setUserLocation(userPos)
        setMapCenter(userPos)
        setMapZoom(15)
        setLocationPermission('granted')
        setIsRequestingLocation(false)
        console.log('User location obtained:', userPos)
      },
      (error) => {
        console.warn('Geolocation error:', error)
        setIsRequestingLocation(false)
        
        if (error.code === error.PERMISSION_DENIED) {
          setLocationPermission('denied')
        } else {
          // Other error (timeout, position unavailable)
          // Keep default Tehran coordinates
          setMapCenter([35.6892, 51.3890])
          setMapZoom(13)
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    )
  }, [])

  // Check location permission status on mount
  useEffect(() => {
    if (!isClient) return

    if (!navigator.geolocation) {
      setLocationPermission('unsupported')
      // Ensure Tehran is set as default
      setMapCenter([35.6892, 51.3890])
      setMapZoom(13)
      return
    }

    // Check if permission was previously granted
    navigator.permissions?.query({ name: 'geolocation' }).then((result) => {
      if (result.state === 'granted') {
        setLocationPermission('granted')
        requestUserLocation()
      } else if (result.state === 'denied') {
        setLocationPermission('denied')
        // Ensure Tehran is set as default when denied
        setMapCenter([35.6892, 51.3890])
        setMapZoom(13)
      } else {
        setLocationPermission('prompt')
        // Show prompt after a short delay
        setTimeout(() => {
          setShowLocationPrompt(true)
        }, 500)
      }

      // Listen for permission changes
      result.addEventListener('change', () => {
        if (result.state === 'granted') {
          setLocationPermission('granted')
          requestUserLocation()
        } else if (result.state === 'denied') {
          setLocationPermission('denied')
        }
      })
    }).catch(() => {
      // Permissions API not supported, show prompt
      // But keep default Tehran until user responds
      setLocationPermission('prompt')
      setMapCenter([35.6892, 51.3890])
      setMapZoom(13)
      setTimeout(() => {
        setShowLocationPrompt(true)
      }, 500)
    })
  }, [isClient, requestUserLocation])

  // Ensure default Tehran is set when location is denied or unsupported
  useEffect(() => {
    if (userLocation) return // Don't override user location
    
    // If location permission is denied or unsupported, ensure we're at Tehran
    if (locationPermission === 'denied' || locationPermission === 'unsupported') {
      setMapCenter([35.6892, 51.3890])
      setMapZoom(13)
      return
    }
    
    // Only center on social hubs if we're still waiting for permission or if permission is granted but no user location yet
    // But don't override if user explicitly denied
    if (locationPermission === 'prompt' || (locationPermission === 'granted' && !userLocation)) {
      console.log('Social hubs loaded:', socialHubs.length, socialHubs)
      if (socialHubs.length > 0) {
        const validHubs = socialHubs.filter(hub => hub.latitude && hub.longitude)
        console.log('Valid hubs with coordinates:', validHubs.length, validHubs)
        
        if (validHubs.length > 0) {
          const lats = validHubs.map(hub => hub.latitude!)
          const lngs = validHubs.map(hub => hub.longitude!)
          const avgLat = lats.reduce((sum, lat) => sum + lat, 0) / lats.length
          const avgLng = lngs.reduce((sum, lng) => sum + lng, 0) / lngs.length
          console.log('Setting map center to:', [avgLat, avgLng])
          setMapCenter([avgLat, avgLng])
        }
      }
    }
  }, [socialHubs, userLocation, locationPermission])

  const handleLocationFound = useCallback((lat: number, lng: number) => {
    setUserLocation([lat, lng])
    setMapCenter([lat, lng])
    setMapZoom(15)
  }, [])


  const handleViewDetails = useCallback((hubId: string) => {
    navigate(`/venue/${hubId}`)
  }, [navigate])

  // Refresh event counts when venues are refetched
  const handleRefetch = useCallback(async () => {
    await refetch()
  }, [refetch])

  const handleCenterOnUser = useCallback(() => {
    if (userLocation) {
      setMapCenter(userLocation)
      setMapZoom(15)
    } else {
      // If permission was denied, show prompt again
      if (locationPermission === 'denied') {
        setShowLocationPrompt(true)
        setLocationPermission('prompt')
      } else {
        // Request location
        requestUserLocation()
      }
    }
  }, [userLocation, locationPermission, requestUserLocation])

  const handleAllowLocation = useCallback(() => {
    requestUserLocation()
  }, [requestUserLocation])

  const handleDenyLocation = useCallback(() => {
    setShowLocationPrompt(false)
    setLocationPermission('denied')
    // Keep default Tehran coordinates
    setMapCenter([35.6892, 51.3890])
    setMapZoom(13)
  }, [])

  if (!isClient) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400">{t('common.loading')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={`min-h-screen bg-slate-900 ${className}`}>
      {/* Header */}
      <div className="bg-slate-800/50 backdrop-blur-sm border-b border-slate-700 sticky top-0 z-50">
        <div className="flex items-center justify-between p-3 sm:p-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <BackButton />
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-xl font-bold text-white truncate">
                {t('common.mapView')}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 truncate">
                {t('common.exploreVenuesOnMap')}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            <button
              onClick={handleCenterOnUser}
              className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
              title={t('common.currentLocation')}
            >
              <Icon name="location" className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            
            <button
              onClick={handleRefetch}
              className="p-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
              title="Refresh venues"
            >
              <Icon name="map" className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Location Permission Prompt */}
      {showLocationPrompt && locationPermission === 'prompt' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-lg p-6 max-w-sm w-full space-y-4 animate-scale-in border border-slate-700">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-r from-blue-500 to-green-500 flex items-center justify-center">
                <Icon name="location" className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                {t('common.locationAccess') || 'Location Access'}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {t('common.locationAccessMessage') || 'We need your location to show nearby venues on the map. Your location will help us provide a better experience.'}
              </p>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={handleDenyLocation}
                className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
              >
                {t('common.notNow') || 'Not Now'}
              </button>
              <button
                onClick={handleAllowLocation}
                disabled={isRequestingLocation}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:opacity-50 text-white rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isRequestingLocation ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>{t('common.requesting') || 'Requesting...'}</span>
                  </>
                ) : (
                  <span>{t('common.allow') || 'Allow'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Location Denied Banner */}
      {locationPermission === 'denied' && !userLocation && (
        <div className="bg-yellow-500/20 border-b border-yellow-500/50 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-yellow-400 text-sm">
            <Icon name="warning" className="w-5 h-5" />
            <span>{t('common.locationDenied') || 'Location access denied. Click the location button to try again.'}</span>
          </div>
          <button
            onClick={handleAllowLocation}
            className="text-yellow-400 hover:text-yellow-300 text-sm underline"
          >
            {t('common.tryAgain') || 'Try Again'}
          </button>
        </div>
      )}

      {/* Map Container */}
      <div className="relative w-full">
        {loading ? (
          <div className="h-[calc(100vh-70px)] sm:h-[calc(100vh-80px)] bg-slate-800 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
              <p className="text-slate-400">{t('common.mapLoading')}</p>
            </div>
          </div>
        ) : error ? (
          <div className="h-[calc(100vh-70px)] sm:h-[calc(100vh-80px)] bg-slate-800 flex items-center justify-center">
            <div className="text-center">
              <Icon name="map" className="w-12 h-12 text-red-500 mx-auto mb-4" />
              <p className="text-red-400 mb-4">{error}</p>
              <button
                onClick={refetch}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Try Again
              </button>
            </div>
          </div>
        ) : (
          <div className="h-[calc(100vh-70px)] sm:h-[calc(100vh-80px)] w-full">
            <MapComponent
              socialHubs={socialHubs}
              center={mapCenter}
              zoom={mapZoom}
              height="100%"
              showVenues={true}
              onViewDetails={handleViewDetails}
              favorites={state.favorites}
              userLocation={userLocation}
            />
          </div>
        )}
      </div>


    </div>
  )
}
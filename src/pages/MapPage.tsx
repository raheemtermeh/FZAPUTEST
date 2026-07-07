import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../contexts/LanguageContext'
import { useSocialHubsMap } from '../hooks/useSocialHubsMap'
import { useStore } from '../state/apiStore'
import MapComponent from '../components/MapComponent'
import Icon from '../components/Icon'
import BackButton from '../components/BackButton'
import {
  getCurrentPosition,
  checkLocationPermission,
  requestLocationPermission,
  isGeolocationSupported,
  isLocationServicesEnabled,
  openLocationSettings,
  canOpenLocationSettings,
  PERMISSION_DENIED,
  type LocationPermissionState,
} from '../utils/geolocation'

interface MapPageProps {
  className?: string
}

const TEHRAN: [number, number] = [35.6892, 51.389]
const DEFAULT_ZOOM = 13
const USER_ZOOM = 15

export default function MapPage({ className = '' }: MapPageProps) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const { state } = useStore()

  const { socialHubs, loading, error, refetch } = useSocialHubsMap()
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null)
  const [mapCenter, setMapCenter] = useState<[number, number]>(TEHRAN)
  const [mapZoom, setMapZoom] = useState(DEFAULT_ZOOM)
  const [isClient, setIsClient] = useState(false)
  const [locationPermission, setLocationPermission] = useState<LocationPermissionState>('prompt')
  const [isRequestingLocation, setIsRequestingLocation] = useState(false)
  const [showGpsDialog, setShowGpsDialog] = useState(false)

  // Only re-run the flow on app resume after the user explicitly chose to open
  // Location Settings, so unrelated tab switches don't trigger checks.
  const awaitingSettingsReturnRef = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    setIsClient(true)
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const resetToDefaultView = useCallback(() => {
    setUserLocation(null)
    setMapCenter(TEHRAN)
    setMapZoom(DEFAULT_ZOOM)
  }, [])

  // Retrieve the current location, animate the camera to it and update the marker.
  const retrieveAndCenter = useCallback(async () => {
    setIsRequestingLocation(true)
    try {
      const { latitude, longitude } = await getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      })
      if (!isMountedRef.current) return

      const position: [number, number] = [latitude, longitude]
      setUserLocation(position)
      setMapCenter(position)
      setMapZoom(USER_ZOOM)
    } catch (err: any) {
      if (!isMountedRef.current) return

      if (err?.code === PERMISSION_DENIED) {
        setLocationPermission('denied')
        return
      }

      // Position unavailable / timeout. This commonly means GPS was turned off
      // after the permission was granted – surface the enable-location dialog.
      const enabled = await isLocationServicesEnabled()
      if (isMountedRef.current && !enabled) {
        setShowGpsDialog(true)
      }
    } finally {
      if (isMountedRef.current) setIsRequestingLocation(false)
    }
  }, [])

  // Full location flow: permission -> GPS services -> retrieve + center.
  const runLocationFlow = useCallback(async () => {
    if (!isGeolocationSupported()) {
      setLocationPermission('unsupported')
      resetToDefaultView()
      return
    }

    // 1. Check permission.
    let permission = await checkLocationPermission()

    // 2. Request it if not granted; stop with a message when denied.
    if (permission !== 'granted') {
      permission = await requestLocationPermission()
      if (!isMountedRef.current) return

      if (permission !== 'granted') {
        setLocationPermission(permission === 'unsupported' ? 'unsupported' : 'denied')
        resetToDefaultView()
        return
      }
    }

    if (!isMountedRef.current) return
    setLocationPermission('granted')

    // 3. Permission granted – check whether device location services are on.
    const enabled = await isLocationServicesEnabled()
    if (!isMountedRef.current) return

    // 4. GPS disabled – prompt the user to enable it.
    if (!enabled) {
      setShowGpsDialog(true)
      return
    }

    setShowGpsDialog(false)

    // 5/6. Retrieve the latest position and animate the camera to it.
    await retrieveAndCenter()
  }, [resetToDefaultView, retrieveAndCenter])

  // Run the flow once the component is mounted on the client.
  useEffect(() => {
    if (!isClient) return
    runLocationFlow()
  }, [isClient, runLocationFlow])

  // Re-check automatically when the user returns from Location Settings.
  useEffect(() => {
    if (!isClient) return

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return
      if (!awaitingSettingsReturnRef.current) return

      awaitingSettingsReturnRef.current = false
      runLocationFlow()
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [isClient, runLocationFlow])

  // Center on the venues' average position while we don't have the user's location.
  useEffect(() => {
    if (userLocation) return

    if (locationPermission === 'denied' || locationPermission === 'unsupported') {
      setMapCenter(TEHRAN)
      setMapZoom(DEFAULT_ZOOM)
      return
    }

    const validHubs = socialHubs.filter((hub) => hub.latitude && hub.longitude)
    if (validHubs.length === 0) return

    const avgLat = validHubs.reduce((sum, hub) => sum + hub.latitude!, 0) / validHubs.length
    const avgLng = validHubs.reduce((sum, hub) => sum + hub.longitude!, 0) / validHubs.length
    setMapCenter([avgLat, avgLng])
  }, [socialHubs, userLocation, locationPermission])

  const handleViewDetails = useCallback(
    (hubId: string) => {
      navigate(`/venue/${hubId}`)
    },
    [navigate]
  )

  const handleRefetch = useCallback(async () => {
    await refetch()
  }, [refetch])

  // "My Location" always re-checks permission, re-checks GPS, retrieves the
  // latest position and animates the camera back to the user.
  const handleMyLocation = useCallback(() => {
    runLocationFlow()
  }, [runLocationFlow])

  const handleEnableLocation = useCallback(async () => {
    if (canOpenLocationSettings()) {
      awaitingSettingsReturnRef.current = true
      try {
        await openLocationSettings()
      } catch {
        awaitingSettingsReturnRef.current = false
      }
      return
    }

    // Web fallback: cannot open OS settings, so just re-run the flow.
    setShowGpsDialog(false)
    runLocationFlow()
  }, [runLocationFlow])

  const handleCancelGpsDialog = useCallback(() => {
    awaitingSettingsReturnRef.current = false
    setShowGpsDialog(false)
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
              onClick={handleMyLocation}
              disabled={isRequestingLocation}
              className="p-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg transition-colors"
              title={t('common.currentLocation')}
            >
              {isRequestingLocation ? (
                <div className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Icon name="location" className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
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

      {/* Location Services (GPS) Off Dialog */}
      {showGpsDialog && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-lg p-6 max-w-sm w-full space-y-4 animate-scale-in border border-slate-700">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-r from-blue-500 to-green-500 flex items-center justify-center">
                <Icon name="location" className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                {t('common.locationServicesOff')}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {t('common.locationServicesOffMessage')}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleCancelGpsDialog}
                className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleEnableLocation}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
              >
                {t('common.enableLocation')}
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
            <span>
              {t('common.locationDenied') ||
                'Location access denied. Click the location button to try again.'}
            </span>
          </div>
          <button
            onClick={handleMyLocation}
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

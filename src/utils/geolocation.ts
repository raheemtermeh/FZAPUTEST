import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { LocationServices } from '../plugins/locationServices'

export type LocationPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported'

export interface Coords {
  latitude: number
  longitude: number
}

export interface GetPositionOptions {
  enableHighAccuracy?: boolean
  timeout?: number
  maximumAge?: number
}

export const PERMISSION_DENIED = 1
export const POSITION_UNAVAILABLE = 2
export const TIMEOUT = 3

/**
 * Normalized geolocation error that mirrors the browser `GeolocationPositionError`
 * shape (`code` + `PERMISSION_DENIED`) so existing handlers keep working on both
 * web and native platforms.
 */
export class LocationError extends Error {
  code: number
  readonly PERMISSION_DENIED = PERMISSION_DENIED
  readonly POSITION_UNAVAILABLE = POSITION_UNAVAILABLE
  readonly TIMEOUT = TIMEOUT

  constructor(message: string, code: number) {
    super(message)
    this.name = 'LocationError'
    this.code = code
  }
}

const isNative = (): boolean => Capacitor.isNativePlatform()

/**
 * Check the current location permission state without prompting the user.
 */
export async function checkLocationPermission(): Promise<LocationPermissionState> {
  if (isNative()) {
    try {
      const status = await Geolocation.checkPermissions()
      const state = status.location
      if (state === 'granted') return 'granted'
      if (state === 'denied') return 'denied'
      return 'prompt'
    } catch {
      return 'prompt'
    }
  }

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return 'unsupported'
  }

  try {
    if (navigator.permissions?.query) {
      const result = await navigator.permissions.query({ name: 'geolocation' as PermissionName })
      return result.state as LocationPermissionState
    }
  } catch {
    // Permissions API not supported – fall back to prompting on demand.
  }

  return 'prompt'
}

/**
 * Explicitly request the OS-level location permission. On native platforms this
 * triggers the Android/iOS runtime permission dialog. On the web the permission
 * is requested implicitly by the browser when reading the position.
 */
export async function requestLocationPermission(): Promise<LocationPermissionState> {
  if (isNative()) {
    try {
      const status = await Geolocation.requestPermissions({ permissions: ['location'] })
      const state = status.location
      if (state === 'granted') return 'granted'
      if (state === 'denied') return 'denied'
      return 'prompt'
    } catch {
      return 'denied'
    }
  }

  return checkLocationPermission()
}

/**
 * Get the user's current position. On native platforms the runtime location
 * permission dialog is requested first so the device actually asks the user for
 * access. Falls back to the browser Geolocation API on the web.
 */
export async function getCurrentPosition(options: GetPositionOptions = {}): Promise<Coords> {
  const { enableHighAccuracy = true, timeout = 15000, maximumAge = 0 } = options

  if (isNative()) {
    const permission = await requestLocationPermission()
    if (permission !== 'granted') {
      throw new LocationError('Location permission denied', PERMISSION_DENIED)
    }

    try {
      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy,
        timeout,
        maximumAge,
      })
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to get current position'
      throw new LocationError(message, POSITION_UNAVAILABLE)
    }
  }

  return new Promise<Coords>((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new LocationError('Geolocation is not supported', POSITION_UNAVAILABLE))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
      },
      (error) => reject(error),
      { enableHighAccuracy, timeout, maximumAge }
    )
  })
}

export const isGeolocationSupported = (): boolean => {
  if (isNative()) return true
  return typeof navigator !== 'undefined' && 'geolocation' in navigator
}

/**
 * Whether the running platform can open the device's Location Settings screen.
 * Only native platforms expose this; on the web it is unsupported.
 */
export const canOpenLocationSettings = (): boolean => isNative()

/**
 * Check whether device location services (GPS) are enabled. This is distinct
 * from the runtime permission: the user can grant permission while GPS is off.
 *
 * On the web there is no API to read the device GPS state separately from the
 * permission, so we optimistically report `true` and let `getCurrentPosition`
 * surface any real failure.
 */
export async function isLocationServicesEnabled(): Promise<boolean> {
  if (isNative()) {
    try {
      const { enabled } = await LocationServices.isEnabled()
      return enabled
    } catch {
      // If the check itself fails, don't block the flow – assume enabled and
      // let position retrieval report the actual error.
      return true
    }
  }

  return true
}

/**
 * Open the device's Location Settings screen so the user can enable GPS. No-op
 * on platforms that cannot open settings (e.g. the web).
 */
export async function openLocationSettings(): Promise<void> {
  if (!isNative()) return
  await LocationServices.openSettings()
}

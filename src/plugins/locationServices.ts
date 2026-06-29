import { registerPlugin } from '@capacitor/core'

export interface LocationServicesPlugin {
  /**
   * Whether device location services (GPS) are enabled. This is independent of
   * the app's runtime location permission.
   */
  isEnabled(): Promise<{ enabled: boolean }>
  /**
   * Open the system Location Settings screen. The caller must re-check the
   * services state once the user returns to the app.
   */
  openSettings(): Promise<void>
}

export const LocationServices = registerPlugin<LocationServicesPlugin>('LocationServices')

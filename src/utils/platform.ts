import { Capacitor } from '@capacitor/core'

export type ClientPlatform = 'android' | 'ios' | 'web'

/**
 * Returns the client platform for payment routing and API headers.
 * Web and native flows must remain independent.
 */
export function getClientPlatform(): ClientPlatform {
  if (typeof window === 'undefined') {
    return 'web'
  }

  if (!Capacitor.isNativePlatform()) {
    return 'web'
  }

  return Capacitor.getPlatform() === 'ios' ? 'ios' : 'android'
}

/** True when running inside a Capacitor native shell (APK / IPA). */
export function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform()
}

/** True when running inside the Android APK. */
export function isAndroidApp(): boolean {
  return getClientPlatform() === 'android'
}

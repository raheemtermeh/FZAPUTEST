/**
 * Utilities for handling images in Capacitor environment
 * Adds cache-busting to prevent stale image caching issues
 */

/**
 * Check if the app is running in Capacitor
 */
export function isCapacitor(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  
  return (
    (window as any).Capacitor !== undefined ||
    (window as any).capacitor !== undefined ||
    navigator.userAgent.includes('CapacitorHttp') ||
    navigator.userAgent.includes('Capacitor')
  )
}

/**
 * Add cache-busting parameter to image URL
 * This prevents Capacitor WebView from serving stale cached images
 */
export function addCacheBusting(url: string | null | undefined): string {
  if (!url || url.trim() === '') {
    return url || ''
  }

  // Don't add cache-busting to data URIs or blob URLs
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return url
  }

  // Don't add cache-busting to placeholder images (local assets)
  if (url.startsWith('/placeholder-') || url.startsWith('./placeholder-')) {
    return url
  }

  // Only add cache-busting in Capacitor environment
  if (!isCapacitor()) {
    return url
  }

  // Add cache-busting parameter
  const separator = url.includes('?') ? '&' : '?'
  // Use timestamp for cache-busting, but update it less frequently to avoid too many requests
  // Update cache-busting every 5 minutes
  const cacheBuster = Math.floor(Date.now() / (5 * 60 * 1000))
  return `${url}${separator}_cb=${cacheBuster}`
}

/**
 * Normalize image URL with cache-busting for Capacitor
 * This should be used for all image URLs that come from the API
 */
export function normalizeImageUrl(url: string | null | undefined): string {
  if (!url || url.trim() === '') {
    return url || ''
  }

  return addCacheBusting(url)
}

/**
 * Clear image cache in Capacitor
 * This can be called on app startup or when images are updated
 */
export async function clearImageCache(): Promise<void> {
  if (!isCapacitor()) {
    return
  }

  try {
    // Clear browser cache for images
    if ('caches' in window) {
      const cacheNames = await caches.keys()
      await Promise.all(
        cacheNames.map(cacheName => caches.delete(cacheName))
      )
    }

    // Clear service worker cache if registered
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_IMAGE_CACHE' })
    }
  } catch (error) {
    console.warn('Failed to clear image cache:', error)
  }
}


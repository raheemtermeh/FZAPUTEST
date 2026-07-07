/**
 * Utility functions for event images
 */
import { normalizeImageUrl } from './capacitorImageUtils'

/**
 * Get the default static image path for an event category
 * @param categoryName - The name of the event category (in Persian)
 * @returns The path to the default static image for that category
 */
export function getDefaultEventImage(categoryName?: string): string {
  if (!categoryName) {
    return '/events/default/board-game.png'
  }

  // Mapping of category names to default image filenames (matches backend)
  const categoryImageMap: Record<string, string> = {
    'مافیا': 'mafia-game.png',
    'تماشای فیلم': 'watching-movies.png',
    'تماشای ورزش': 'watching-soccer.png',
    'تماشای مسابقات ورزشی': 'watching-soccer.png',
    'گیمینگ گروهی': 'group-games.png',
    'بازی های گروهی': 'group-games.png',
    'بازی‌های گروهی': 'group-games.png',
    'بازی های رومیزی': 'board-game.png',
    'بازی‌های رومیزی': 'board-game.png',
    'موسیقی زنده': 'live-music.png',
    'مطالعه کتاب': 'read-book.png',
    'کتابخوانی': 'read-book.png',
    'تظاهر': 'pretencion.png',
    'ادایی': 'pretencion.png',
  }

  const imageFilename = categoryImageMap[categoryName] || 'board-game.png'
  return `/events/default/${imageFilename}`
}

/**
 * Get event image URL with fallback to default static image
 * @param imageUrl - The image URL from the API (can be null, empty, or undefined)
 * @param categoryName - The category name for fallback
 * @returns A valid image URL (either the provided one or the default static image)
 */
export function getEventImageUrl(imageUrl: string | null | undefined, categoryName?: string): string {
  // If image URL is empty, null, or undefined, use default
  if (!imageUrl || imageUrl.trim() === '') {
    return getDefaultEventImage(categoryName)
  }

  // Normalize URL with cache-busting for Capacitor
  return normalizeImageUrl(imageUrl)
}

/**
 * Handle image error by falling back to default static image
 * @param e - The error event
 * @param categoryName - The category name for fallback
 */
export function handleEventImageError(
  e: React.SyntheticEvent<HTMLImageElement, Event>,
  categoryName?: string
): void {
  const target = e.currentTarget
  const currentSrc = target.src

  // Don't retry if we're already showing the default image
  if (currentSrc.includes('/events/default/')) {
    return
  }

  // Set to default static image based on category
  target.src = getDefaultEventImage(categoryName)
}


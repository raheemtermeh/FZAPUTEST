/**
 * Resolve amenity / requirement keys from the API to localized labels.
 * Supports camelCase keys (e.g. foodService) and legacy Persian strings stored in DB.
 */

type TranslateFn = (key: string) => string

const AMENITY_ICONS: Record<string, string> = {
  parking: 'car',
  nearMetro: 'map-pin',
  groupWatching: 'users',
  restrooms: 'bath',
  airConditioning: 'snowflake',
  wifi: 'wifi',
  privateParking: 'car',
  projector: 'monitor',
  tvScreens: 'tv',
  soundSystem: 'volume-2',
  outdoorSpace: 'tree-pine',
  library: 'book',
  foodService: 'utensils',
  gamingEquipment: 'gamepad-2',
  smokingArea: 'cigarette',
  bar: 'wine',
  kitchen: 'chef-hat',
  security: 'shield',
  privateRooms: 'door-closed',
  wheelchairAccessible: 'accessibility',
  petFriendly: 'paw-print',
  access24_7: 'clock',
  lockerStorage: 'lock',
}

function isCamelCaseKey(value: string): boolean {
  return /^[a-z][a-zA-Z0-9_]*$/.test(value)
}

function translateOrFallback(t: TranslateFn, key: string, fallback: string): string {
  const translated = t(key)
  return translated === key ? fallback : translated
}

export function getAmenityDisplayData(amenity: string, t: TranslateFn): { icon: string; name: string } {
  const trimmed = (amenity || '').trim()
  if (!trimmed) {
    return { icon: 'check', name: '' }
  }

  if (!isCamelCaseKey(trimmed)) {
    return { icon: 'check', name: trimmed }
  }

  const name = translateOrFallback(
    t,
    `pages.venueDetail.amenityLabels.${trimmed}`,
    trimmed
  )

  return {
    icon: AMENITY_ICONS[trimmed] || 'check',
    name,
  }
}

export function getRequirementLabel(requirement: string, t: TranslateFn): string {
  const trimmed = (requirement || '').trim()
  if (!trimmed) {
    return ''
  }

  if (!isCamelCaseKey(trimmed)) {
    return trimmed
  }

  return translateOrFallback(t, `pages.eventRequirements.${trimmed}`, trimmed)
}

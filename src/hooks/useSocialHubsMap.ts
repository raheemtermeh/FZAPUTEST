import { useState, useEffect, useCallback } from 'react'
import { apiService, SocialHub } from '../services/api'
import { useStore } from '../state/apiStore'

interface UseSocialHubsMapReturn {
  socialHubs: SocialHub[]
  loading: boolean
  error: string | null
  refetch: () => Promise<void>
}

const filterHubsWithLocation = (hubs: SocialHub[]) =>
  hubs.filter(hub => hub.latitude && hub.longitude)

export function useSocialHubsMap(): UseSocialHubsMapReturn {
  const { state } = useStore()
  const [socialHubs, setSocialHubs] = useState<SocialHub[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchSocialHubs = useCallback(async (forceNetwork = false) => {
    const storeHubs = filterHubsWithLocation(state.socialHubs)
    if (!forceNetwork && storeHubs.length > 0) {
      setSocialHubs(storeHubs)
      setLoading(false)
      setError(null)
      return
    }

    try {
      setLoading(true)
      setError(null)

      const response = await apiService.socialHubs.list({ page_size: 100 })
      const hubsWithLocation = filterHubsWithLocation(response.results)

      setSocialHubs(hubsWithLocation)
    } catch (err) {
      console.error('Failed to fetch social hubs:', err)
      setError('Failed to load venues')
      setSocialHubs(storeHubs)
    } finally {
      setLoading(false)
    }
  }, [state.socialHubs])

  useEffect(() => {
    fetchSocialHubs()
  }, [fetchSocialHubs])

  return {
    socialHubs,
    loading,
    error,
    refetch: () => fetchSocialHubs(true),
  }
}

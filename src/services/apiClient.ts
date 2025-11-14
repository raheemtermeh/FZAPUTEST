// Centralized API client for all API requests
import { API_CONFIG } from '../config/api'
import { cacheService } from './cacheService'

interface CacheOptions {
  enabled?: boolean
  ttl?: number // Time to live in milliseconds
  tags?: string[] // Tags for cache invalidation
  key?: string // Custom cache key (default: endpoint + params)
}

class ApiClient {
  private baseURL: string
  private timeout: number
  private isRefreshing: boolean = false

  constructor() {
    this.baseURL = API_CONFIG.API_BASE_URL
    this.timeout = API_CONFIG.REQUEST_TIMEOUT
  }

  /**
   * Get the full URL for an endpoint
   */
  private getUrl(endpoint: string): string {
    // Remove leading slash if present to avoid double slashes
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint
    return `${this.baseURL}/${cleanEndpoint}`
  }

  /**
   * Generate cache key from endpoint and params
   */
  private getCacheKey(endpoint: string, params?: Record<string, any>, customKey?: string): string {
    if (customKey) {
      return customKey
    }
    
    const baseKey = endpoint.replace(/\//g, '_').replace(/^_/, '')
    if (params) {
      const paramsStr = Object.entries(params)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => `${key}_${String(value)}`)
        .join('_')
      return `${baseKey}_${paramsStr}`
    }
    return baseKey
  }

  /**
   * Get authorization headers
   */
  private getAuthHeaders(): Record<string, string> {
    const token = localStorage.getItem('access_token')
    return token ? { 'Authorization': `Bearer ${token}` } : {}
  }

  /**
   * Refresh access token using refresh token
   */
  private async refreshAccessToken(): Promise<string | null> {
    if (this.isRefreshing) {
      // If a refresh is already in progress, poll for the new token briefly
      // to avoid multiple concurrent refreshes
      return new Promise(resolve => {
        const start = Date.now()
        const interval = setInterval(() => {
          const newToken = localStorage.getItem('access_token')
          if (newToken || Date.now() - start > 1500) {
            clearInterval(interval)
            resolve(newToken)
          }
        }, 100)
      })
    }
    
    const refreshToken = localStorage.getItem('refresh_token')
    if (!refreshToken) {
      return null
    }
    
    this.isRefreshing = true
    try {
      const response = await fetch(`${this.baseURL}/auth/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: refreshToken }),
      })
      if (!response.ok) {
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        return null
      }
      const data = await response.json()
      const newAccess = data?.access
      if (newAccess) {
        localStorage.setItem('access_token', newAccess)
        return newAccess
      }
      return null
    } catch (e) {
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      return null
    } finally {
      this.isRefreshing = false
    }
  }
  
  /**
   * Wrapper around fetch that attaches Authorization and retries once on 401 with refresh
   */
  private async authorizedFetch(input: string, init: RequestInit = {}, requireAuth: boolean = true): Promise<Response> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    }
    
    if (requireAuth) {
      Object.assign(headers, this.getAuthHeaders())
    }
    
    let response = await fetch(input, { ...init, headers })
    
    if (requireAuth && response.status === 401) {
      const newAccess = await this.refreshAccessToken()
      if (newAccess) {
        const retryHeaders: Record<string, string> = {
          ...headers,
          'Authorization': `Bearer ${newAccess}`,
        }
        response = await fetch(input, { ...init, headers: retryHeaders })
      }
    }
    
    return response
  }

  /**
   * Make a GET request with optional caching
   */
  async get<T>(
    endpoint: string, 
    params?: Record<string, any>,
    cacheOptions?: CacheOptions
  ): Promise<T> {
    // Check cache if enabled
    const cacheEnabled = cacheOptions?.enabled !== false
    if (cacheEnabled) {
      const cacheKey = this.getCacheKey(endpoint, params, cacheOptions?.key)
      const cached = cacheService.get<T>(cacheKey)
      if (cached !== null) {
        return cached
      }
    }

    const url = new URL(this.getUrl(endpoint))
    
    // Add query parameters
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value))
        }
      })
    }

    const response = await this.authorizedFetch(
      url.toString(),
      { method: 'GET' },
      true
    )

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await response.json()
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        // If response is not JSON, use status text
        errorMessage = response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    let data: T
    try {
      data = await response.json()
    } catch (e) {
      throw new Error(`Failed to parse response as JSON: ${e instanceof Error ? e.message : 'Unknown error'}`)
    }
    
    // Cache the response if enabled
    if (cacheEnabled) {
      const cacheKey = this.getCacheKey(endpoint, params, cacheOptions?.key)
      if (cacheOptions?.tags && cacheOptions.tags.length > 0) {
        cacheService.setWithTags(cacheKey, data, cacheOptions.tags, cacheOptions?.ttl)
      } else {
        cacheService.set(cacheKey, data, cacheOptions?.ttl)
      }
    }

    return data
  }

  /**
   * Make a POST request
   */
  async post<T>(endpoint: string, data?: any, invalidateCache?: string[]): Promise<T> {
    const response = await this.authorizedFetch(
      this.getUrl(endpoint),
      {
        method: 'POST',
        body: data ? JSON.stringify(data) : undefined,
      },
      true
    )

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await response.json()
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    let result: T
    try {
      result = await response.json()
    } catch (e) {
      throw new Error(`Failed to parse response as JSON: ${e instanceof Error ? e.message : 'Unknown error'}`)
    }
    
    // Invalidate cache after successful POST
    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach(tag => this.invalidateCacheByTag(tag))
    } else {
      // Default: invalidate cache for the endpoint pattern
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }
    
    return result
  }

  /**
   * Make a PUT request
   */
  async put<T>(endpoint: string, data?: any, invalidateCache?: string[]): Promise<T> {
    const response = await this.authorizedFetch(
      this.getUrl(endpoint),
      {
        method: 'PUT',
        body: data ? JSON.stringify(data) : undefined,
      },
      true
    )

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await response.json()
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    let result: T
    try {
      result = await response.json()
    } catch (e) {
      throw new Error(`Failed to parse response as JSON: ${e instanceof Error ? e.message : 'Unknown error'}`)
    }
    
    // Invalidate cache after successful PUT
    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach(tag => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }
    
    return result
  }

  /**
   * Make a PATCH request
   */
  async patch<T>(endpoint: string, data?: any, invalidateCache?: string[]): Promise<T> {
    const response = await this.authorizedFetch(
      this.getUrl(endpoint),
      {
        method: 'PATCH',
        body: data ? JSON.stringify(data) : undefined,
      },
      true
    )

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await response.json()
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    let result: T
    try {
      result = await response.json()
    } catch (e) {
      throw new Error(`Failed to parse response as JSON: ${e instanceof Error ? e.message : 'Unknown error'}`)
    }
    
    // Invalidate cache after successful PATCH
    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach(tag => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }
    
    return result
  }

  /**
   * Make a DELETE request
   */
  async delete<T>(endpoint: string, invalidateCache?: string[]): Promise<T> {
    const response = await this.authorizedFetch(
      this.getUrl(endpoint),
      { method: 'DELETE' },
      true
    )

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await response.json()
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    // DELETE requests might not return JSON
    const text = await response.text()
    let result: T
    if (text) {
    try {
        result = JSON.parse(text)
    } catch {
        // If it's not valid JSON, return empty object or text
        result = (text.trim() ? text : {}) as T
      }
    } else {
      result = {} as T
    }
    
    // Invalidate cache after successful DELETE
    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach(tag => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }
    
    return result
  }

  /**
   * Get API endpoints
   */
  get endpoints() {
    return API_CONFIG.ENDPOINTS
  }

  /**
   * Invalidate cache by tag
   */
  invalidateCacheByTag(tag: string): number {
    return cacheService.invalidateTag(tag)
  }

  /**
   * Invalidate cache by pattern
   */
  invalidateCacheByPattern(pattern: string | RegExp): number {
    return cacheService.deletePattern(pattern)
  }

  /**
   * Clear all API cache
   */
  clearCache(): void {
    cacheService.clear()
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return cacheService.getStats()
  }
}

// Export cache options type
export type { CacheOptions }

// Export a singleton instance
export const apiClient = new ApiClient()
export default apiClient
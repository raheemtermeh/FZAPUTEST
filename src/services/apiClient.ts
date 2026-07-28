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

  constructor() {
    this.baseURL = API_CONFIG.API_BASE_URL
    this.timeout = API_CONFIG.REQUEST_TIMEOUT
  }

  /**
   * Get the full URL for an endpoint
   */
  private getUrl(endpoint: string): string {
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
   * Authorization headers only. Platform routing (web vs Android) is sent in the
   * POST body via getPaymentRequestMetadata(), not as a global header — that
   * avoids CORS preflight issues on web while Capacitor uses the same body fields.
   */
  private getAuthHeaders(): Record<string, string> {
    const token = localStorage.getItem('access_token')
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  private getRequestHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      ...this.getAuthHeaders(),
    }
  }

  /**
   * Keep GET headers CORS-safe to avoid unnecessary preflight on public reads.
   * `Content-Type: application/json` and custom headers trigger OPTIONS.
   */
  private getGetRequestHeaders(): Record<string, string> {
    return {
      Accept: 'application/json',
      ...this.getAuthHeaders(),
    }
  }

  private isJsonResponse(response: Response): boolean {
    const contentType = response.headers.get('content-type')
    return contentType?.includes('application/json') ?? false
  }

  /**
   * Safely parse JSON responses and surface HTML error pages clearly.
   */
  private async safeJsonParse<T>(response: Response, allowEmpty: boolean = false): Promise<T> {
    const isJson = this.isJsonResponse(response)
    const text = await response.text()
    const trimmedText = text.trim()

    if (!trimmedText) {
      if (allowEmpty) {
        return {} as T
      }
      throw new Error(`Empty response from server. Status: ${response.status}`)
    }

    const isHtml =
      trimmedText.startsWith('<!DOCTYPE') ||
      trimmedText.startsWith('<!doctype') ||
      trimmedText.startsWith('<html') ||
      trimmedText.startsWith('<HTML') ||
      trimmedText.startsWith('<!') ||
      trimmedText.toLowerCase().includes('<!doctype') ||
      (trimmedText.startsWith('<') && trimmedText.includes('<html'))

    if (isHtml) {
      const statusMatch =
        trimmedText.match(/<title>.*?(\d{3}).*?<\/title>/i) ||
        trimmedText.match(/Status.*?(\d{3})/i)
      const statusCode = statusMatch ? statusMatch[1] : response.status

      console.error('Server returned HTML instead of JSON:', {
        url: response.url,
        status: response.status,
        contentType: response.headers.get('content-type'),
        htmlPreview: trimmedText.substring(0, 500),
      })

      throw new Error(
        `Server returned HTML instead of JSON (Status: ${statusCode}). This usually means the endpoint doesn't exist or there's a server error. URL: ${response.url || 'unknown'}`
      )
    }

    if (!isJson && !trimmedText.startsWith('{') && !trimmedText.startsWith('[')) {
      throw new Error(
        `Response is not JSON. Content-Type: ${response.headers.get('content-type')}, Status: ${response.status}, URL: ${response.url || 'unknown'}`
      )
    }

    try {
      return JSON.parse(text) as T
    } catch {
      if (trimmedText.startsWith('<')) {
        throw new Error(
          `Server returned HTML instead of JSON (Status: ${response.status}). URL: ${response.url || 'unknown'}`
        )
      }
      throw new Error(`Failed to parse response as JSON: ${trimmedText.substring(0, 200)}...`)
    }
  }

  async get<T>(
    endpoint: string,
    params?: Record<string, any>,
    cacheOptions?: CacheOptions
  ): Promise<T> {
    const cacheEnabled = cacheOptions?.enabled !== false
    if (cacheEnabled) {
      const cacheKey = this.getCacheKey(endpoint, params, cacheOptions?.key)
      const cached = cacheService.get<T>(cacheKey)
      if (cached !== null) {
        return cached
      }
    }

    const baseUrl = this.getUrl(endpoint)
    const url = baseUrl.startsWith('http')
      ? new URL(baseUrl)
      : new URL(baseUrl, window.location.origin)

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value))
        }
      })
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.getGetRequestHeaders(),
    })

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await this.safeJsonParse<any>(response)
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = e instanceof Error ? e.message : response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    const data = await this.safeJsonParse<T>(response)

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

  async post<T>(endpoint: string, data?: any, invalidateCache?: string[]): Promise<T> {
    const response = await fetch(this.getUrl(endpoint), {
      method: 'POST',
      headers: this.getRequestHeaders(),
      body: data ? JSON.stringify(data) : undefined,
    })

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      let errorData: any = null
      try {
        errorData = await this.safeJsonParse<any>(response)
        if (errorData.detail) {
          errorMessage = errorData.detail
        } else if (errorData.error) {
          errorMessage = errorData.error
        } else if (errorData.message) {
          errorMessage = errorData.message
        } else if (errorData.non_field_errors && Array.isArray(errorData.non_field_errors)) {
          errorMessage = errorData.non_field_errors.join(', ')
        } else if (typeof errorData === 'object') {
          const fieldErrors = Object.entries(errorData)
            .map(([field, errors]: [string, any]) => {
              if (Array.isArray(errors)) {
                return `${field}: ${errors.join(', ')}`
              }
              return `${field}: ${errors}`
            })
            .join('; ')
          if (fieldErrors) {
            errorMessage = fieldErrors
          }
        }
      } catch (e) {
        errorMessage = e instanceof Error ? e.message : response.statusText || errorMessage
      }

      const error = new Error(errorMessage) as any
      error.status = response.status
      error.response = { data: errorData, status: response.status }
      throw error
    }

    const result = await this.safeJsonParse<T>(response)

    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach((tag) => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }

    return result
  }

  async put<T>(endpoint: string, data?: any, invalidateCache?: string[]): Promise<T> {
    const response = await fetch(this.getUrl(endpoint), {
      method: 'PUT',
      headers: this.getRequestHeaders(),
      body: data ? JSON.stringify(data) : undefined,
    })

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await this.safeJsonParse<any>(response)
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = e instanceof Error ? e.message : response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    const result = await this.safeJsonParse<T>(response)

    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach((tag) => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }

    return result
  }

  async patch<T>(endpoint: string, data?: any, invalidateCache?: string[]): Promise<T> {
    const response = await fetch(this.getUrl(endpoint), {
      method: 'PATCH',
      headers: this.getRequestHeaders(),
      body: data ? JSON.stringify(data) : undefined,
    })

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await this.safeJsonParse<any>(response)
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch (e) {
        errorMessage = e instanceof Error ? e.message : response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    const result = await this.safeJsonParse<T>(response)

    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach((tag) => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }

    return result
  }

  async delete<T>(endpoint: string, invalidateCache?: string[]): Promise<T> {
    const response = await fetch(this.getUrl(endpoint), {
      method: 'DELETE',
      headers: this.getRequestHeaders(),
    })

    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`
      try {
        const errorData = await response.json()
        errorMessage = errorData.detail || errorData.error || errorData.message || errorMessage
      } catch {
        errorMessage = response.statusText || errorMessage
      }
      throw new Error(errorMessage)
    }

    let result: T
    try {
      result = await this.safeJsonParse<T>(response, true)
    } catch {
      result = {} as T
    }

    if (invalidateCache && invalidateCache.length > 0) {
      invalidateCache.forEach((tag) => this.invalidateCacheByTag(tag))
    } else {
      this.invalidateCacheByPattern(endpoint.replace(/\//g, '_'))
    }

    return result
  }

  get endpoints() {
    return API_CONFIG.ENDPOINTS
  }

  invalidateCacheByTag(tag: string): number {
    return cacheService.invalidateTag(tag)
  }

  invalidateCacheByPattern(pattern: string | RegExp): number {
    return cacheService.deletePattern(pattern)
  }

  clearCache(): void {
    cacheService.clear()
  }

  getCacheStats() {
    return cacheService.getStats()
  }
}

export type { CacheOptions }

export const apiClient = new ApiClient()
export default apiClient

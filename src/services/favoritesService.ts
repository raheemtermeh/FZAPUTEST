/**
 * Favorites Service
 * Handles all favorites-related API calls
 */

import { API_CONFIG } from '../config/api'

export interface SocialHub {
  id: string;
  name: string;
  address: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  average_rating?: number;
  image_url?: string;
  postal_code?: number;
  amenities: string[];
  events_count: number;
  owner: {
    id: string;
    f_name: string;
    l_name: string;
    mobile_number: string;
  };
}

export interface FavoritesResponse {
  customer_id: string;
  favorites: SocialHub[];
  count: number;
  message: string;
}

export interface FavoriteActionResponse {
  customer_id: string;
  social_hub_id: string;
  social_hub_name: string;
  is_favorite: boolean;
  message: string;
  action?: string;
}

export interface FavoriteStatusResponse {
  customer_id: string;
  social_hub_id: string;
  social_hub_name: string;
  is_favorite: boolean;
}

export interface FavoritesCountResponse {
  customer_id: string;
  favorites_count: number;
  message: string;
}

/**
 * Validates and sanitizes ID parameters to prevent SSRF and injection attacks
 */
function validateId(id: string): string {
  if (!id || typeof id !== 'string') {
    throw new Error('Invalid ID parameter');
  }
  // Only allow alphanumeric characters, hyphens, and underscores
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error('Invalid ID format');
  }
  // Limit length to prevent DoS
  if (id.length > 100) {
    throw new Error('ID too long');
  }
  return id;
}

class FavoritesService {
  private baseUrl = API_CONFIG.API_BASE_URL;

  /**
   * Get all favorites for a customer with full details
   */
  async getFavorites(customerId: string, accessToken: string): Promise<FavoritesResponse> {
    const validatedId = validateId(customerId);
    const response = await fetch(`${this.baseUrl}/customers/${encodeURIComponent(validatedId)}/favorites/`, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch favorites: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Add a social hub to favorites
   */
  async addToFavorites(
    customerId: string, 
    socialHubId: string, 
    accessToken: string
  ): Promise<FavoriteActionResponse> {
    const validatedCustomerId = validateId(customerId);
    const validatedHubId = validateId(socialHubId);
    const response = await fetch(
      `${this.baseUrl}/customers/${encodeURIComponent(validatedCustomerId)}/favorites/${encodeURIComponent(validatedHubId)}/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to add to favorites: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Remove a social hub from favorites
   */
  async removeFromFavorites(
    customerId: string, 
    socialHubId: string, 
    accessToken: string
  ): Promise<FavoriteActionResponse> {
    const validatedCustomerId = validateId(customerId);
    const validatedHubId = validateId(socialHubId);
    const response = await fetch(
      `${this.baseUrl}/customers/${encodeURIComponent(validatedCustomerId)}/favorites/${encodeURIComponent(validatedHubId)}/remove/`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to remove from favorites: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Toggle favorite status
   */
  async toggleFavorite(
    customerId: string, 
    socialHubId: string, 
    accessToken: string
  ): Promise<FavoriteActionResponse> {
    const validatedCustomerId = validateId(customerId);
    const validatedHubId = validateId(socialHubId);
    const response = await fetch(
      `${this.baseUrl}/customers/${encodeURIComponent(validatedCustomerId)}/favorites/${encodeURIComponent(validatedHubId)}/toggle/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to toggle favorite: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Check if a social hub is in favorites
   */
  async checkFavoriteStatus(
    customerId: string, 
    socialHubId: string, 
    accessToken: string
  ): Promise<FavoriteStatusResponse> {
    const validatedCustomerId = validateId(customerId);
    const validatedHubId = validateId(socialHubId);
    const response = await fetch(
      `${this.baseUrl}/customers/${encodeURIComponent(validatedCustomerId)}/favorites/${encodeURIComponent(validatedHubId)}/check/`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to check favorite status: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get favorites count
   */
  async getFavoritesCount(customerId: string, accessToken: string): Promise<FavoritesCountResponse> {
    const validatedId = validateId(customerId);
    const response = await fetch(
      `${this.baseUrl}/customers/${encodeURIComponent(validatedId)}/favorites/count/`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get favorites count: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Clear all favorites
   */
  async clearAllFavorites(customerId: string, accessToken: string): Promise<{
    message: string;
    customer_id: string;
    favorites_count: number;
    cleared_count: number;
  }> {
    const validatedId = validateId(customerId);
    const response = await fetch(
      `${this.baseUrl}/customers/${encodeURIComponent(validatedId)}/favorites/clear/`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to clear favorites: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Batch check favorite status for multiple social hubs
   */
  async batchCheckFavoriteStatus(
    customerId: string, 
    socialHubIds: string[], 
    accessToken: string
  ): Promise<Record<string, boolean>> {
    const validatedCustomerId = validateId(customerId);
    // Validate all IDs
    const validatedIds = socialHubIds.map(id => validateId(id));
    
    const promises = validatedIds.map(id => 
      this.checkFavoriteStatus(validatedCustomerId, id, accessToken)
        .then(result => ({ id, is_favorite: result.is_favorite }))
        .catch(() => ({ id, is_favorite: false }))
    );

    const results = await Promise.all(promises);
    
    // Use Object.hasOwnProperty or Object.prototype.hasOwnProperty.call for safe property access
    return results.reduce((acc, { id, is_favorite }) => {
      if (Object.prototype.hasOwnProperty.call(acc, id)) {
        acc[id] = is_favorite;
      } else {
        Object.defineProperty(acc, id, {
          value: is_favorite,
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
      return acc;
    }, {} as Record<string, boolean>);
  }
}

export const favoritesService = new FavoritesService();
export default favoritesService;

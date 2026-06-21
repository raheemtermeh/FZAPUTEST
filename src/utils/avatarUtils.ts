/**
 * Utility function to normalize avatar URLs
 * Handles both filename format (e.g., "avatar1.jpg") and full path/URL format
 * 
 * @param avatar - The avatar value from the API (filename or full path/URL)
 * @returns Normalized avatar URL
 */
export function getAvatarUrl(avatar: string | null | undefined): string | null {
  if (!avatar) {
    return null
  }

  // If it's already a full URL (http:// or https://), return as-is
  if (avatar.startsWith('http://') || avatar.startsWith('https://')) {
    return avatar
  }

  // If it starts with /media/ or /avatars/, it's already a full path, return as-is
  if (avatar.startsWith('/media/') || avatar.startsWith('/avatars/')) {
    return avatar
  }

  // Otherwise, assume it's a filename and prepend /avatars/
  return `/avatars/${avatar}`
}



















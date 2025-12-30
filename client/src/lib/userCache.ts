import { getUser } from './api';

interface CachedUser {
  displayName: string;
  avatarDataUrl?: string;
  timestamp: number;
}

const userCache = new Map<string, CachedUser>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function getUserProfile(address: string): Promise<{ displayName: string; avatarDataUrl?: string }> {
  // Check cache first
  const cached = userCache.get(address);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return { displayName: cached.displayName, avatarDataUrl: cached.avatarDataUrl };
  }

  // Fetch from backend
  try {
    const user = await getUser(address);
    const profile = {
      displayName: user?.displayName || `User ${address.slice(0, 6)}`,
      avatarDataUrl: user?.avatarDataUrl,
    };
    
    // Update cache
    userCache.set(address, {
      ...profile,
      timestamp: Date.now(),
    });
    
    return profile;
  } catch (e) {
    // Fallback if fetch fails
    const fallback = {
      displayName: `User ${address.slice(0, 6)}`,
      avatarDataUrl: undefined,
    };
    return fallback;
  }
}

export function clearUserCache() {
  userCache.clear();
}

export function invalidateUser(address: string) {
  userCache.delete(address);
}

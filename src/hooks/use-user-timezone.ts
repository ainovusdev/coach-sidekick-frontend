'use client'

import { useQuery } from '@tanstack/react-query'
import axios from '@/lib/axios-config'
import { useAuth } from '@/contexts/auth-context'

/**
 * Cache key for a user's saved IANA zone. Per user, because the value is kept
 * for the life of the tab and must not carry over to whoever signs in next.
 */
export const savedTimezoneKey = (userId: string | null) =>
  ['auth', 'me', 'timezone', userId] as const

/**
 * The signed-in user's saved IANA timezone from `/auth/me`, as a query.
 *
 * Cached for the life of the tab. The saved zone only changes through
 * `TimezoneSync` (first visit, or the user accepting its prompt), which
 * writes the new value into this cache itself, so there is nothing to refetch.
 *
 * @param enabled - Skip the fetch entirely when false.
 */
export function useSavedTimezoneQuery(enabled: boolean = true) {
  const { isAuthenticated, userId } = useAuth()

  return useQuery({
    queryKey: savedTimezoneKey(userId),
    queryFn: async (): Promise<string | null> => {
      const res = await axios.get('/auth/me')
      return (res.data?.timezone as string | null) ?? null
    },
    enabled: enabled && isAuthenticated && !!userId,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  })
}

/**
 * Fetch the authenticated coach's saved IANA timezone from `/auth/me`.
 *
 * Returns `null` until resolved (or when disabled / unauthenticated), in which
 * case callers should fall back to the browser zone.
 *
 * @param enabled - Skip the fetch entirely when false (e.g. client-portal /
 *   public surfaces that should use the browser zone, not the coach's).
 */
export function useUserTimezone(enabled: boolean = true): string | null {
  const { data } = useSavedTimezoneQuery(enabled)
  return data ?? null
}

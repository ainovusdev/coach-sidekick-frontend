import { useQuery, UseQueryOptions } from '@tanstack/react-query'

import { useAuth } from '@/contexts/auth-context'
import { ApiClient } from '@/lib/api-client'
import { queryKeys } from '@/lib/query-client'

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

export interface ClientProfile {
  client_id: string
  name: string | null
  email: string | null
  coach_name: string | null
  /** The profile this tab's requests resolve to. */
  is_active: boolean
  /** What the server picks on its own: the coach the person works with now. */
  is_default: boolean
}

/**
 * Every coaching profile the logged-in user owns as a coachee (Phase 5c).
 *
 * A user coached by more than one coach has several profiles; single-profile
 * users get a one-item list and the switcher renders nothing. The list comes
 * default-first. ApiClient injects the X-Active-Client header once the tab is
 * pinned (see ProfileSwitcher); before that the server answers with the saved
 * choice, else its default, so `is_active` is always the tab's real profile.
 *
 * The cache key carries the signed-in user. Signing out does not empty the
 * query cache, so without it the next person to sign in on the same tab would
 * get the previous person's coaches in the switcher for up to five minutes.
 */
export function useClientProfiles(
  options?: Omit<UseQueryOptions<ClientProfile[]>, 'queryKey' | 'queryFn'>,
) {
  const { userId } = useAuth()
  return useQuery({
    queryKey: [...queryKeys.clientPortal.all, 'profiles', userId] as const,
    queryFn: () =>
      ApiClient.get(`${API_URL}/client-portal/profiles`) as Promise<
        ClientProfile[]
      >,
    staleTime: 5 * 60 * 1000,
    ...options,
    enabled: !!userId && (options?.enabled ?? true),
  })
}

/**
 * Save the profile the person picked, on their account, so a new tab, a new
 * login and another device open on it. Returns the updated profile list.
 */
export function saveActiveClientProfile(clientId: string) {
  return ApiClient.put(`${API_URL}/client-portal/profiles/active`, {
    client_id: clientId,
  }) as Promise<ClientProfile[]>
}

import { useQuery, UseQueryOptions } from '@tanstack/react-query'
import {
  ClientService,
  ClientArchiveView,
  ClientListResponse,
  SimpleClientListResponse,
} from '@/services/client-service'
import { SessionService, SessionListResponse } from '@/services/session-service'
import { Client } from '@/types/meeting'
import { queryKeys } from '@/lib/query-client'

/**
 * Hook to fetch lightweight client list for dropdowns and dashboard
 *
 * Features:
 * - Only fetches id, name, email - much faster than full list
 * - Cached for 5 minutes
 * - Use this for client selectors, dropdowns, and anywhere you just need basic client info
 *
 * @example
 * const { data, isLoading } = useClientsSimple()
 * const clients = data?.clients ?? []
 */
export function useClientsSimple(
  options?: Omit<
    UseQueryOptions<SimpleClientListResponse>,
    'queryKey' | 'queryFn'
  >,
) {
  return useQuery({
    queryKey: queryKeys.clients.simple(),
    queryFn: () => ClientService.listClientsSimple(),
    staleTime: 5 * 60 * 1000, // 5 minutes
    ...options,
  })
}

/**
 * Hook to fetch full clients list with all details
 *
 * Features:
 * - Includes session stats, invitation status, portal access, etc.
 * - Cached for 5 minutes
 * - Use only on dedicated clients page where all data is needed
 *
 * @example
 * const { data, isLoading, error } = useClients()
 * const clients = data?.clients ?? []
 */
export function useClients(
  options?: Omit<UseQueryOptions<ClientListResponse>, 'queryKey' | 'queryFn'>,
  view: ClientArchiveView = 'active',
) {
  return useQuery({
    // The default (active) view keeps the original key so existing cache
    // reads/invalidations are unchanged.
    queryKey:
      view === 'active'
        ? queryKeys.clients.list()
        : queryKeys.clients.list({ archived: view }),
    queryFn: () => ClientService.listClients(view),
    staleTime: 5 * 60 * 1000, // 5 minutes
    ...options,
  })
}

/**
 * Hook to fetch a single client by ID
 *
 * Features:
 * - Cached for 5 minutes per client
 * - Auto-refetches when client ID changes
 * - Can be disabled when clientId is undefined
 *
 * @param clientId - The client ID to fetch
 * @param options - Additional react-query options
 *
 * @example
 * const { data: client, isLoading } = useClient(clientId)
 */
export function useClient(
  clientId: string | undefined,
  options?: Omit<UseQueryOptions<Client>, 'queryKey' | 'queryFn' | 'enabled'>,
) {
  return useQuery({
    queryKey: queryKeys.clients.detail(clientId!),
    queryFn: () => ClientService.getClient(clientId!),
    enabled: !!clientId, // Only fetch if clientId exists
    staleTime: 5 * 60 * 1000, // 5 minutes
    ...options,
  })
}

/**
 * The portal link a coach can copy for a client (sign-in page, or the open
 * invitation's own link). Fetched ahead of the click so copying stays inside
 * the click itself, which Safari requires for clipboard writes.
 *
 * The key sits under the client's detail key, so anything that refreshes the
 * client (invite sent, invite cancelled) refreshes the link too.
 */
export function useClientPortalLink(
  clientId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.clients.portalLink(clientId!),
    queryFn: () => ClientService.getPortalLink(clientId!),
    enabled: !!clientId && enabled,
    // An invitation link is short-lived and replaced on re-invite.
    staleTime: 30 * 1000,
    retry: false,
  })
}

/**
 * Hook to fetch all sessions for a specific client
 *
 * Features:
 * - Cached for 5 minutes
 * - Fetches the client's complete session history (all pages)
 *
 * @param clientId - The client ID
 * @param options - Additional react-query options
 *
 * @example
 * const { data, isLoading } = useClientSessions(clientId)
 * const sessions = data?.sessions ?? []
 */
export function useClientSessions(
  clientId: string | undefined,
  options?: Omit<
    UseQueryOptions<SessionListResponse>,
    'queryKey' | 'queryFn' | 'enabled'
  >,
) {
  return useQuery({
    queryKey: queryKeys.clients.sessions(clientId!),
    queryFn: () => SessionService.getClientSessions(clientId!),
    enabled: !!clientId,
    staleTime: 5 * 60 * 1000, // 5 minutes
    ...options,
  })
}

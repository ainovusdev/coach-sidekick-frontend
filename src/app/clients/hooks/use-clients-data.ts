import { useState, useMemo, useEffect } from 'react'
import { useClients } from '@/hooks/queries/use-clients'
import { useCoaches } from '@/hooks/queries/use-coaches'
import { Client } from '@/types/meeting'
import type { ClientArchiveView } from '@/services/client-service'
import {
  hasNoRecentSession,
  NO_RECENT_SESSION_PARAM,
} from '@/lib/clients/no-recent-session'

export type StatusFilter =
  | 'all'
  | 'active'
  | 'invited'
  | 'not_invited'
  | 'no_recent_session'
export type SortBy = 'name' | 'recent' | 'oldest' | 'sessions'

/**
 * Custom hook for clients page data management
 * Manages filter state, search, sort, and client-side filtering
 */
export function useClientsData() {
  // Filter and search state
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [selectedCoachId, setSelectedCoachId] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<SortBy>('recent')
  // Active vs archived is a server-side slice; the filters below run within it.
  const [archiveView, setArchiveView] =
    useState<Extract<ClientArchiveView, 'active' | 'archived'>>('active')

  // The dashboard's "N clients with no session in 30+ days" chip lands here
  // with `?filter=no-recent-session`: show those clients, longest wait first.
  // Read once on mount (not `useSearchParams`, which would need a Suspense
  // boundary around the whole page) and then leave the controls to the coach.
  useEffect(() => {
    const filter = new URLSearchParams(window.location.search).get('filter')
    if (filter === NO_RECENT_SESSION_PARAM) {
      setStatusFilter('no_recent_session')
      setSortBy('oldest')
      setArchiveView('active')
    }
  }, [])

  // Data fetching via TanStack Query
  const {
    data: clientsData,
    isLoading,
    error: queryError,
    refetch,
  } = useClients(undefined, archiveView)
  const { data: coachesData, isLoading: loadingCoaches } = useCoaches()

  const clients = clientsData?.clients ?? []
  const error = queryError ? 'Failed to load clients' : null

  // Transform coaches data
  const coaches = useMemo(() => {
    if (!coachesData?.coaches) return []
    return coachesData.coaches.map(coach => ({
      id: coach.id,
      name: coach.name,
    }))
  }, [coachesData?.coaches])

  // Helper to check if client is active (session in last 7 days)
  const isClientActive = (client: Client): boolean => {
    const stats = client.client_session_stats?.[0]
    if (!stats?.last_session_date) return false
    const daysDiff = Math.ceil(
      (Date.now() - new Date(stats.last_session_date).getTime()) /
        (1000 * 60 * 60 * 24),
    )
    return daysDiff <= 7
  }

  // Sort clients
  const sortClients = (a: Client, b: Client): number => {
    const statsA = a.client_session_stats?.[0]
    const statsB = b.client_session_stats?.[0]

    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name)
      case 'sessions':
        return (statsB?.total_sessions || 0) - (statsA?.total_sessions || 0)
      case 'oldest': {
        // Longest since the last session first; never-met clients last.
        const oldA = statsA?.last_session_date
          ? new Date(statsA.last_session_date).getTime()
          : Number.POSITIVE_INFINITY
        const oldB = statsB?.last_session_date
          ? new Date(statsB.last_session_date).getTime()
          : Number.POSITIVE_INFINITY
        if (oldA === oldB) return a.name.localeCompare(b.name)
        return oldA - oldB
      }
      case 'recent':
      default:
        const dateA = statsA?.last_session_date
          ? new Date(statsA.last_session_date).getTime()
          : 0
        const dateB = statsB?.last_session_date
          ? new Date(statsB.last_session_date).getTime()
          : 0
        return dateB - dateA
    }
  }

  // Client-side filtering and sorting
  const filteredClients = useMemo(() => {
    return clients
      .filter(client => {
        // Search filter
        const matchesSearch =
          client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          client.notes?.toLowerCase().includes(searchTerm.toLowerCase())

        // Status filter
        let matchesStatus = true
        if (statusFilter === 'active') {
          matchesStatus = isClientActive(client)
        } else if (statusFilter === 'invited') {
          matchesStatus = client.invitation_status === 'invited'
        } else if (statusFilter === 'not_invited') {
          matchesStatus =
            client.invitation_status === 'not_invited' ||
            !client.invitation_status
        } else if (statusFilter === 'no_recent_session') {
          // The dashboard counts the coach's own clients only, so this does too.
          matchesStatus =
            client.is_my_client !== false &&
            hasNoRecentSession(
              client.client_session_stats?.[0]?.last_session_date,
            )
        }

        // Coach filter (filter by coach who owns/assigned the client)
        const matchesCoach =
          !selectedCoachId || client.coach_id === selectedCoachId

        return matchesSearch && matchesStatus && matchesCoach
      })
      .sort(sortClients)
  }, [clients, searchTerm, statusFilter, selectedCoachId, sortBy])

  // Separate into ownership categories
  const myClients = useMemo(
    () => filteredClients.filter(c => c.is_my_client !== false),
    [filteredClients],
  )
  const assignedClients = useMemo(
    () => filteredClients.filter(c => c.is_my_client === false),
    [filteredClients],
  )

  // Stats calculations
  const stats = useMemo(() => {
    const totalSessions = clients.reduce(
      (acc, c) => acc + (c.client_session_stats?.[0]?.total_sessions || 0),
      0,
    )
    const activeThisWeek = clients.filter(isClientActive).length

    return {
      myClientsCount: clients.filter(c => c.is_my_client !== false).length,
      assignedClientsCount: clients.filter(c => c.is_my_client === false)
        .length,
      totalSessions,
      activeThisWeek,
    }
  }, [clients])

  // Derived state
  const hasActiveFilters = statusFilter !== 'all' || selectedCoachId !== null
  const selectedCoach = coaches.find(c => c.id === selectedCoachId)

  // Action handlers
  const handleStatusFilter = (status: StatusFilter) => {
    setStatusFilter(status)
  }

  const handleCoachFilter = (coachId: string | null) => {
    setSelectedCoachId(coachId)
  }

  const handleClearFilters = () => {
    setStatusFilter('all')
    setSelectedCoachId(null)
  }

  return {
    // Raw data
    clients: filteredClients,
    myClients,
    assignedClients,
    coaches,

    // Stats
    stats,

    // Loading states
    isLoading,
    loadingCoaches,
    error,

    // Search
    searchTerm,
    setSearchTerm,

    // Status filter
    statusFilter,
    handleStatusFilter,

    // Coach filter
    selectedCoachId,
    selectedCoach,
    handleCoachFilter,

    // General filters
    hasActiveFilters,
    handleClearFilters,

    // Sort
    sortBy,
    setSortBy,

    // Active / archived view
    archiveView,
    setArchiveView,

    // Actions
    refetch,
  }
}

'use client'

import { useState, useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import {
  useCreateCommitment,
  useUpdateCommitment,
  useDiscardCommitment,
} from '@/hooks/mutations/use-commitment-mutations'
import { useQueryClient } from '@tanstack/react-query'
import { useCommitments } from '@/hooks/queries/use-commitments'
import { useTargets } from '@/hooks/queries/use-targets'
import { useSprints } from '@/hooks/queries/use-sprints'
import { useAuth } from '@/contexts/auth-context'
import { useClient } from '@/hooks/queries/use-clients'
import { CommitmentService } from '@/services/commitment-service'
import { Commitment } from '@/types/commitment'
import {
  CommitmentPanel,
  PanelCommitment,
  PanelCommitmentGroup,
  groupCommitmentsBySession,
} from './commitment-panel'
import { CommitmentDetailPanel } from './commitment-detail-panel'

// The list endpoint's order: due date ascending with undated rows last, then
// newest first. Re-applied after merging the two open lists so the Active tab
// reads as one list by due date. Rows carry no status label there, so listing
// In Progress first looks like the dates jump for no reason.
function sortLikeBackend(commitments: Commitment[]): Commitment[] {
  return [...commitments].sort((a, b) => {
    if (a.target_date !== b.target_date) {
      if (!a.target_date) return 1
      if (!b.target_date) return -1
      return a.target_date < b.target_date ? -1 : 1
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  })
}

interface QuickCommitmentProps {
  sessionId: string
  clientId: string
}

export function QuickCommitment({ sessionId, clientId }: QuickCommitmentProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  // Name + login of the client, so the panel's picker can offer "the client".
  const { data: clientRecord } = useClient(clientId)
  const createCommitment = useCreateCommitment()
  const updateCommitment = useUpdateCommitment()
  const discardCommitment = useDiscardCommitment()
  const [isExtracting, setIsExtracting] = useState(false)

  // Full detail panel state
  const [detailCommitmentId, setDetailCommitmentId] = useState<string | null>(
    null,
  )

  // Optimistic draft overrides: confirmed drafts shown as active, rejected drafts hidden
  const [optimisticUpdates, setOptimisticUpdates] = useState<
    Record<string, { title: string; target_date?: string; status: string }>
  >({})
  const [optimisticRemovals, setOptimisticRemovals] = useState<Set<string>>(
    new Set(),
  )

  const handleExtract = async () => {
    setIsExtracting(true)
    try {
      const extracted = await CommitmentService.extractFromSession(
        sessionId,
        clientId,
      )
      if (extracted.length === 0) toast.info('No commitments found yet')
      else {
        toast.success(`Found ${extracted.length} commitment(s)`)
        // Immediately refetch session commitments so drafts appear
        await queryClient.invalidateQueries({ queryKey: ['commitments'] })
      }
    } catch {
      toast.error('Failed to extract commitments')
    } finally {
      setIsExtracting(false)
    }
  }

  const handleConfirmDraft = useCallback(
    async (
      id: string,
      data: { title: string; target_date?: string; target_ids?: string[] },
    ) => {
      // Optimistically show as active with edited data
      setOptimisticUpdates(prev => ({
        ...prev,
        [id]: {
          title: data.title,
          target_date: data.target_date,
          status: 'active',
        },
      }))
      try {
        await updateCommitment.mutateAsync({
          commitmentId: id,
          data: {
            title: data.title,
            target_date: data.target_date,
            status: 'active',
          },
        })
      } catch {
        // Revert on failure
        setOptimisticUpdates(prev => {
          const next = { ...prev }
          delete next[id]
          return next
        })
        toast.error('Failed to accept commitment')
      }
    },
    [updateCommitment],
  )

  const handleRejectDraft = useCallback(
    async (id: string) => {
      // Optimistically remove
      setOptimisticRemovals(prev => new Set(prev).add(id))
      try {
        await discardCommitment.mutateAsync(id)
      } catch {
        // Revert on failure
        setOptimisticRemovals(prev => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        toast.error('Failed to discard commitment')
      }
    },
    [discardCommitment],
  )

  // Handle opening full detail panel for a commitment
  const handleOpenFull = useCallback((commitment: PanelCommitment) => {
    if (!commitment.id) return
    setDetailCommitmentId(commitment.id)
  }, [])

  // Session commitments
  const { data: sessionData, isLoading: loadingSession } = useCommitments(
    {
      session_id: sessionId,
      client_id: clientId,
      include_drafts: true,
    },
    {
      refetchInterval: 30000,
    },
  )

  // Targets and sprints for linking
  const { data: clientTargets = [] } = useTargets({ client_id: clientId })
  const { data: clientSprints = [] } = useSprints({
    client_id: clientId,
    status: 'active',
  })

  // Every open commitment for this client, and the finished ones. Queries, not
  // local state, so an edit made anywhere else on the screen (the board over
  // the meeting, the detail panel) lands here through the shared cache.
  const { data: activeData, isLoading: loadingActiveList } = useCommitments(
    { client_id: clientId, status: 'active' },
    { refetchInterval: 30000 },
  )
  const { data: inProgressData, isLoading: loadingInProgress } = useCommitments(
    { client_id: clientId, status: 'in_progress' },
    { refetchInterval: 30000 },
  )
  const { data: completedData, isLoading: loadingCompleted } = useCommitments({
    client_id: clientId,
    status: 'completed',
  })
  const { data: abandonedData, isLoading: loadingAbandoned } = useCommitments({
    client_id: clientId,
    status: 'abandoned',
  })

  const allActiveCommitments = useMemo<Commitment[]>(
    () =>
      sortLikeBackend([
        ...(inProgressData?.commitments ?? []),
        ...(activeData?.commitments ?? []),
      ]),
    [activeData, inProgressData],
  )
  const loadingActive = loadingActiveList || loadingInProgress

  const pastGroups = useMemo<PanelCommitmentGroup[]>(
    () =>
      groupCommitmentsBySession([
        ...(completedData?.commitments ?? []),
        ...(abandonedData?.commitments ?? []),
      ] as PanelCommitment[]),
    [completedData, abandonedData],
  )
  const loadingPast = loadingCompleted || loadingAbandoned

  const sessionCommitments = [...(sessionData?.commitments ?? [])]
    .filter(c => !optimisticRemovals.has(c.id))
    .map(c =>
      optimisticUpdates[c.id] ? { ...c, ...optimisticUpdates[c.id] } : c,
    )
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )

  return (
    <>
      <CommitmentPanel
        variant="coach"
        client={{
          id: clientId,
          name: clientRecord?.name ?? null,
          email: clientRecord?.email ?? null,
          user_id: clientRecord?.user_id ?? null,
        }}
        sessionCommitments={sessionCommitments as PanelCommitment[]}
        loadingSession={loadingSession}
        activeCommitments={allActiveCommitments as PanelCommitment[]}
        loadingActive={loadingActive}
        pastGroups={pastGroups}
        loadingPast={loadingPast}
        targets={clientTargets.map((t: any) => ({
          id: t.id,
          title: t.title,
          goal_titles: t.goal_titles || [],
        }))}
        loadingTargets={false}
        sprints={(clientSprints as any[]).map((s: any) => ({
          id: s.id,
          title: s.title,
          status: s.status,
          target_ids: clientTargets
            .filter((t: any) => t.sprint_ids?.includes(s.id))
            .map((t: any) => t.id),
        }))}
        onCreateCommitment={data => {
          createCommitment.mutate({
            client_id: clientId,
            session_id: sessionId,
            title: data.title,
            target_date: data.target_date,
            type: 'commitment',
            priority: 'medium',
            assigned_to_id: data.assigned_to_id,
            target_ids: data.target_ids,
          })
        }}
        isSaving={createCommitment.isPending}
        onToggleComplete={async commitment => {
          const newStatus =
            commitment.status === 'completed' ? 'active' : 'completed'
          await updateCommitment.mutateAsync({
            commitmentId: commitment.id,
            data: { status: newStatus },
          })
        }}
        onEditCommitment={async (id, data) => {
          await updateCommitment.mutateAsync({ commitmentId: id, data })
        }}
        onDeleteCommitment={async id => {
          await discardCommitment.mutateAsync(id)
        }}
        onExtract={handleExtract}
        isExtracting={isExtracting}
        onConfirmDraft={handleConfirmDraft}
        onRejectDraft={handleRejectDraft}
        onOpenFull={handleOpenFull}
        currentUserId={user?.id}
      />

      {/* Full Commitment Detail Sidebar */}
      <CommitmentDetailPanel
        commitmentId={detailCommitmentId}
        clientId={clientId}
        onClose={() => setDetailCommitmentId(null)}
        onNavigate={setDetailCommitmentId}
        onCommitmentUpdate={() => {
          queryClient.invalidateQueries({ queryKey: ['commitments'] })
        }}
      />
    </>
  )
}

'use client'

/**
 * LiveBoardOverlay: the client's board over the live meeting screen, with
 * everything on it editable as on the client page.
 */

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard } from 'lucide-react'
import { ClientBoard } from '@/components/board/client-board'
import { useClient } from '@/hooks/queries/use-clients'
import { useCommitments } from '@/hooks/queries/use-commitments'
import { useGoals } from '@/hooks/queries/use-goals'
import { useSprints } from '@/hooks/queries/use-sprints'
import { useTargets } from '@/hooks/queries/use-targets'
import { queryKeys } from '@/lib/query-client'
import { MeetingOverlay, type MeetingOverlayChrome } from './meeting-overlay'

/** How often the board re-reads itself while it is on screen. */
const LIVE_REFRESH_MS = 30_000

interface LiveBoardOverlayProps extends MeetingOverlayChrome {
  clientId?: string
  clientName?: string | null
}

export function LiveBoardOverlay({
  clientId,
  clientName: clientNameProp,
  ...chrome
}: LiveBoardOverlayProps) {
  const { open } = chrome
  const queryClient = useQueryClient()
  const layerOpenRef = useRef(false)

  // The session a bot reports does not always carry its client's name; the
  // client record does, and the commitments column has already loaded it.
  const { data: clientRecord } = useClient(clientId)
  const clientName = clientNameProp || clientRecord?.name || null

  // Opening: show what is cached and refresh behind it.
  useEffect(() => {
    if (!open) return
    for (const queryKey of [
      queryKeys.goals.all,
      queryKeys.targets.all,
      queryKeys.sprints.all,
      queryKeys.commitments.all,
    ]) {
      queryClient.invalidateQueries({ queryKey })
    }
  }, [open, queryClient])

  return (
    <MeetingOverlay
      {...chrome}
      testId="live-board-overlay"
      size="full"
      icon={<LayoutDashboard className="h-4 w-4" />}
      title={clientName ? `${clientName}'s board` : 'Client board'}
      closeNoun="the board"
      layerOpenRef={layerOpenRef}
    >
      <div className="h-full p-4">
        {clientId ? (
          <ClientBoard
            key={clientId}
            clientId={clientId}
            clientName={clientName ?? undefined}
            layout="fill"
            refetchIntervalMs={open ? LIVE_REFRESH_MS : false}
            onLayerOpenChange={layerOpen => {
              layerOpenRef.current = layerOpen
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-3">
            No client is linked to this session yet.
          </div>
        )}
      </div>
    </MeetingOverlay>
  )
}

/**
 * Loads the board's four lists as soon as the meeting knows its client, so the
 * first open has nothing to wait for. Renders nothing.
 */
export function BoardDataWarmup({ clientId }: { clientId: string }) {
  useGoals(clientId)
  useTargets({ client_id: clientId })
  useSprints({ client_id: clientId })
  useCommitments({ client_id: clientId })
  return null
}

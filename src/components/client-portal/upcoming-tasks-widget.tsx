'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Target,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Circle,
  PlayCircle,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDateOnly, isPastDate } from '@/lib/date-utils'
import { useAuth } from '@/contexts/auth-context'
import { useCommitments } from '@/hooks/queries/use-commitments'
import { useConfetti } from '@/hooks/use-confetti'
import { queryKeys } from '@/lib/query-client'
import { ClientCommitmentService } from '@/services/client-commitment-service'
import { isAssignedTo, isClientsOwn } from '@/lib/commitments/assignee'
import { priorityInfo } from '@/lib/commitments/labels'
import { TONE_CLASS } from '@/lib/tone'
import { AssigneeChip } from '@/components/people/assignee-chip'
import { AutomaticChip } from '@/components/commitments/automatic-chip'
import { commitmentTypeLabels } from '@/types/commitment'
import type { Commitment, CommitmentStatus } from '@/types/commitment'

interface UpcomingCommitmentsWidgetProps {
  clientId?: string
  /** Open a commitment (the dashboard's detail panel). Rows are static without it. */
  onOpen?: (commitment: Commitment) => void
}

const OPEN = new Set(['active', 'in_progress'])

function byDueDate(a: Commitment, b: Commitment) {
  if (!a.target_date) return 1
  if (!b.target_date) return -1
  return new Date(a.target_date).getTime() - new Date(b.target_date).getTime()
}

/**
 * The coachee's own open commitments, soonest first. Anything on this profile
 * that is someone else's (the coach's, say) sits in a collapsed group below,
 * labelled by the person; opening it follows the server's `can_edit`.
 */
export function UpcomingTasksWidget({
  clientId,
  onOpen,
}: UpcomingCommitmentsWidgetProps) {
  const { userId } = useAuth()
  const queryClient = useQueryClient()
  const { fireConfetti } = useConfetti()
  const [showOthers, setShowOthers] = useState(false)
  const { data: commitmentsData } = useCommitments(
    clientId ? { client_id: clientId } : undefined,
    { enabled: !!clientId },
  )

  const { mine, others } = useMemo(() => {
    const open = (commitmentsData?.commitments ?? []).filter((c: Commitment) =>
      OPEN.has(c.status),
    )
    const mine: Commitment[] = []
    const others: Commitment[] = []
    for (const c of open) {
      if (isClientsOwn(c) || isAssignedTo(c, userId)) mine.push(c)
      else others.push(c)
    }
    return {
      mine: mine.sort(byDueDate).slice(0, 5),
      others: others.sort(byDueDate),
    }
  }, [commitmentsData, userId])

  // Same cache entry the board on this page reads, so both move together.
  const listKey = queryKeys.commitments.list(
    clientId ? { client_id: clientId } : undefined,
  )

  const setStatus = async (commitment: Commitment, next: CommitmentStatus) => {
    const previous = queryClient.getQueryData(listKey)
    queryClient.setQueryData(listKey, (old: any) =>
      old?.commitments
        ? {
            ...old,
            commitments: old.commitments.map((c: Commitment) =>
              c.id === commitment.id ? { ...c, status: next } : c,
            ),
          }
        : old,
    )
    try {
      await ClientCommitmentService.updateCommitment(commitment.id, {
        status: next as 'active' | 'in_progress' | 'completed',
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.commitments.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.targets.all })
      return true
    } catch (error) {
      console.error('Error updating commitment:', error)
      queryClient.setQueryData(listKey, previous)
      toast.error("Couldn't update that commitment. Nothing was changed.")
      return false
    }
  }

  const complete = async (commitment: Commitment) => {
    const before = commitment.status
    if (!(await setStatus(commitment, 'completed'))) return
    fireConfetti({ intensity: 'medium' })
    toast.success('Marked complete', {
      description: commitment.title,
      action: {
        label: 'Undo',
        onClick: () => void setStatus(commitment, before),
      },
    })
  }

  return (
    <Card className="border-line" data-testid="portal-your-commitments">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Target className="h-4 w-4 text-ink-3 " />
            Your commitments
          </CardTitle>
          {/* The board on this page lists every commitment; a bare
              /client-portal/dashboard link just reloaded the page. */}
          <Link href="/client-portal/dashboard#board">
            <Button variant="ghost" size="sm" className="text-xs h-7">
              View all
              <ArrowRight className="h-3 w-3 ml-1" />
            </Button>
          </Link>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {mine.length === 0 ? (
          <p className="text-sm text-ink-3 text-center py-4">
            Nothing open right now
          </p>
        ) : (
          <div className="space-y-1">
            {mine.map(c => (
              <Row
                key={c.id}
                commitment={c}
                mine
                onOpen={onOpen}
                onComplete={complete}
              />
            ))}
          </div>
        )}

        {others.length > 0 && (
          <div className="mt-3 border-t border-line pt-2">
            <button
              type="button"
              onClick={() => setShowOthers(v => !v)}
              aria-expanded={showOthers}
              className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-xs text-ink-3 hover:bg-surface-2 hover:text-ink-2"
              data-testid="portal-also-on-profile"
            >
              {showOthers ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Also on this profile
              <span className="ml-auto tabular-nums text-ink-4">
                {others.length}
              </span>
            </button>
            {showOthers && (
              <div className="mt-1 space-y-1">
                {others.map(c => (
                  <Row
                    key={c.id}
                    commitment={c}
                    mine={false}
                    onOpen={onOpen}
                    onComplete={complete}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * One click on the circle completes a commitment. Only where the server says
 * this viewer may edit the row, and never on the kinds whose completion has
 * its own rules (automatic rows, personal milestones, timeline events): those
 * keep a plain icon and are completed from their own panel.
 */
function canCompleteInline(commitment: Commitment): boolean {
  return (
    commitment.can_edit !== false &&
    commitment.source !== 'rule' &&
    !commitment.milestone &&
    !commitment.timeline_event
  )
}

function Row({
  commitment,
  mine,
  onOpen,
  onComplete,
}: {
  commitment: Commitment
  mine: boolean
  onOpen?: (commitment: Commitment) => void
  onComplete?: (commitment: Commitment) => void
}) {
  const isOverdue =
    !!commitment.target_date && isPastDate(commitment.target_date)
  const priority = priorityInfo(commitment.priority)
  const Main: 'button' | 'div' = onOpen ? 'button' : 'div'
  const completable = !!onComplete && canCompleteInline(commitment)
  const statusIcon =
    commitment.status === 'in_progress' ? (
      <PlayCircle className="h-4 w-4 text-ds-accent" />
    ) : (
      <Circle className="h-4 w-4 text-ink-4" />
    )
  return (
    <div
      className={cn(
        'flex w-full items-start gap-1 rounded-md px-0.5',
        onOpen && 'hover:bg-surface-2',
      )}
      data-testid="portal-commitment-row"
      data-mine={mine}
      data-commitment={commitment.id}
    >
      {completable ? (
        <button
          type="button"
          onClick={() => onComplete?.(commitment)}
          aria-label={`Mark "${commitment.title}" complete`}
          title="Mark complete"
          className="group/complete mt-1 flex-shrink-0 rounded-full p-1 hover:bg-forest-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="portal-commitment-complete"
        >
          <span className="group-hover/complete:hidden group-focus-visible/complete:hidden">
            {statusIcon}
          </span>
          <CheckCircle2 className="hidden h-4 w-4 text-forest group-hover/complete:block group-focus-visible/complete:block" />
        </button>
      ) : (
        <div className="mt-1 flex-shrink-0 p-1">{statusIcon}</div>
      )}
      <Main
        {...(onOpen
          ? { type: 'button', onClick: () => onOpen(commitment) }
          : {})}
        className="flex-1 min-w-0 py-1.5 pr-1 text-left"
      >
        <p
          className={cn(
            'text-sm font-medium truncate',
            mine ? 'text-ink' : 'text-ink-2',
          )}
        >
          {commitment.title}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          {!mine && <AssigneeChip commitment={commitment} size="xs" />}
          <AutomaticChip commitment={commitment} />
          <span
            className={cn(
              'inline-flex h-4 items-center rounded-full px-1.5 text-[10px] font-medium',
              TONE_CLASS[priority.tone],
            )}
          >
            {priority.label}
          </span>
          {commitment.type && commitment.type !== 'commitment' && (
            <span className="text-[10px] text-ink-3 ">
              {commitmentTypeLabels[commitment.type] || commitment.type}
            </span>
          )}
          {commitment.target_date && (
            <span
              className={cn(
                'text-xs flex items-center gap-1',
                isOverdue ? 'text-vermillion font-medium' : 'text-ink-3',
              )}
            >
              {isOverdue && <AlertCircle className="h-3 w-3" />}
              {formatDateOnly(commitment.target_date, 'MMM d')}
            </span>
          )}
        </div>
      </Main>
    </div>
  )
}

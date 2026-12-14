'use client'

/**
 * ClientBoard: a client's whole board (Vision / Meta Performance Outcomes /
 * Sprints tree + commitments kanban) with everything it needs to be edited:
 * the form modals, the commitment panels and the delete confirmations.
 *
 * Self-contained so a host only passes the client. The live meeting overlay
 * uses it; the client page and the portal dashboard still wire the tree by
 * hand and can move here later.
 */

import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react'
import { GoalsTreeView } from '@/app/clients/[clientId]/components/goals-tree-view'
import { UnifiedCreationModal } from '@/app/clients/[clientId]/components/unified-creation-modal'
import { CommitmentCreatePanel } from '@/components/commitments/commitment-create-panel'
import { CommitmentDetailPanel } from '@/components/commitments/commitment-detail-panel'
import { GoalFormModal } from '@/components/goals/goal-form-modal'
import { SprintFormModal } from '@/components/sprints/sprint-form-modal'
import { TargetFormModal } from '@/components/sprints/target-form-modal'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useGoals } from '@/hooks/queries/use-goals'
import { useSprints } from '@/hooks/queries/use-sprints'
import { queryKeys } from '@/lib/query-client'
import { GoalService } from '@/services/goal-service'
import { SprintService } from '@/services/sprint-service'
import { TargetService } from '@/services/target-service'

type RecordType = 'goal' | 'outcome' | 'sprint'

const RECORD_COPY: Record<
  RecordType,
  { noun: string; title: string; note?: string; warning: string }
> = {
  goal: {
    noun: 'vision',
    title: 'Vision',
    note: 'Deleting this vision will unlink it from any associated outcomes. The outcomes themselves will remain and stay linked to their sprints and commitments.',
    warning: 'This action cannot be undone.',
  },
  outcome: {
    noun: 'outcome',
    title: 'Outcome',
    warning:
      'This action cannot be undone. This will also delete all associated commitments for this outcome.',
  },
  sprint: {
    noun: 'sprint',
    title: 'Sprint',
    note: 'Deleting this sprint will unlink it from any associated outcomes. The outcomes themselves will remain.',
    warning: 'This action cannot be undone.',
  },
}

export interface ClientBoardProps {
  clientId: string
  clientName?: string
  /** `fill` takes the height of the container instead of the viewport. */
  layout?: 'page' | 'fill'
  /** Poll the board while it is on screen; off by default. */
  refetchIntervalMs?: number | false
  /**
   * One of the board's own drawers (a record, a commitment, the create panel)
   * opened or closed. A host that closes on Escape uses it to stand down.
   */
  onLayerOpenChange?: (open: boolean) => void
}

export function ClientBoard({
  clientId,
  clientName,
  layout = 'page',
  refetchIntervalMs = false,
  onLayerOpenChange,
}: ClientBoardProps) {
  const queryClient = useQueryClient()

  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [outcomeModalOpen, setOutcomeModalOpen] = useState(false)
  const [sprintModalOpen, setSprintModalOpen] = useState(false)
  const [unifiedCreateOpen, setUnifiedCreateOpen] = useState(false)
  const [commitmentCreateOpen, setCommitmentCreateOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<any>(null)
  const [editingOutcome, setEditingOutcome] = useState<any>(null)
  const [editingSprint, setEditingSprint] = useState<any>(null)
  const [selectedCommitmentId, setSelectedCommitmentId] = useState<
    string | null
  >(null)
  const [recordDrawerOpen, setRecordDrawerOpen] = useState(false)
  // The record stays set while the dialog animates out, so its copy holds.
  const [pendingDelete, setPendingDelete] = useState<{
    type: RecordType
    record: any
  } | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const askDelete = (type: RecordType, record: any) => {
    setPendingDelete({ type, record })
    setDeleteOpen(true)
  }

  // The outcome form and the "new…" chooser offer visions and active sprints.
  const { data: goals = [] } = useGoals(clientId)
  const { data: activeSprints = [] } = useSprints({
    client_id: clientId,
    status: 'active',
  })

  const layerOpen =
    recordDrawerOpen || selectedCommitmentId !== null || commitmentCreateOpen
  useEffect(() => {
    onLayerOpenChange?.(layerOpen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerOpen])

  const refresh = (...keys: (readonly unknown[])[]) => {
    keys.forEach(queryKey => queryClient.invalidateQueries({ queryKey }))
  }

  const handleDelete = async () => {
    if (!pendingDelete?.record?.id) return
    const { type, record } = pendingDelete
    const copy = RECORD_COPY[type]
    setIsDeleting(true)
    try {
      if (type === 'goal') {
        await GoalService.deleteGoal(record.id)
        refresh(queryKeys.goals.all, queryKeys.targets.all)
      } else if (type === 'outcome') {
        await TargetService.deleteTarget(record.id)
        refresh(queryKeys.targets.all, queryKeys.commitments.all)
      } else {
        await SprintService.deleteSprint(record.id)
        refresh(queryKeys.sprints.all, queryKeys.targets.all)
      }
      toast.success(`${copy.title} Deleted`, {
        description: `"${record.title}" has been deleted successfully`,
      })
      setDeleteOpen(false)
    } catch (error) {
      console.error(`Error deleting ${copy.noun}:`, error)
      toast.error(`Failed to delete ${copy.noun}`, {
        description: 'Please try again later',
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const handleCompleteOutcome = async (outcome: any) => {
    if (!outcome?.id) return
    try {
      await TargetService.updateTarget(outcome.id, { status: 'completed' })
      refresh(queryKeys.targets.all)
      toast.success('Outcome Completed', {
        description: `"${outcome.title}" has been marked as complete`,
      })
    } catch (error) {
      console.error('Error completing outcome:', error)
      toast.error('Failed to complete outcome', {
        description: 'Please try again later',
      })
    }
  }

  const handleCompleteSprint = async (sprint: any) => {
    if (!sprint?.id) return
    try {
      await SprintService.updateSprint(sprint.id, { status: 'completed' })
      refresh(queryKeys.sprints.all)
      toast.success('Sprint Completed', {
        description: `"${sprint.title}" has been marked as complete`,
      })
    } catch (error) {
      console.error('Error completing sprint:', error)
      toast.error('Failed to complete sprint', {
        description: 'Please try again later',
      })
    }
  }

  const deleteCopy = pendingDelete ? RECORD_COPY[pendingDelete.type] : null

  return (
    <>
      <GoalsTreeView
        clientId={clientId}
        clientName={clientName}
        layout={layout}
        refetchIntervalMs={refetchIntervalMs}
        onDetailOpenChange={setRecordDrawerOpen}
        onCreateNew={() => setUnifiedCreateOpen(true)}
        onCreateGoal={() => setGoalModalOpen(true)}
        onCreateSprint={() => setSprintModalOpen(true)}
        onCreateOutcome={() => setOutcomeModalOpen(true)}
        onCreateCommitment={() => setCommitmentCreateOpen(true)}
        onCommitmentClick={commitment => setSelectedCommitmentId(commitment.id)}
        onEditGoal={goal => {
          setEditingGoal(goal)
          setGoalModalOpen(true)
        }}
        onDeleteGoal={goal => askDelete('goal', goal)}
        onEditOutcome={outcome => {
          setEditingOutcome(outcome)
          setOutcomeModalOpen(true)
        }}
        onDeleteOutcome={outcome => askDelete('outcome', outcome)}
        onCompleteOutcome={handleCompleteOutcome}
        onEditSprint={sprint => {
          setEditingSprint(sprint)
          setSprintModalOpen(true)
        }}
        onDeleteSprint={sprint => askDelete('sprint', sprint)}
        onCompleteSprint={handleCompleteSprint}
      />

      <GoalFormModal
        open={goalModalOpen}
        onOpenChange={open => {
          setGoalModalOpen(open)
          if (!open) setEditingGoal(null)
        }}
        clientId={clientId}
        goal={editingGoal}
        mode={editingGoal ? 'edit' : 'create'}
        onSuccess={() => {
          setEditingGoal(null)
          refresh(queryKeys.goals.all)
        }}
      />

      <TargetFormModal
        open={outcomeModalOpen}
        onOpenChange={open => {
          setOutcomeModalOpen(open)
          if (!open) setEditingOutcome(null)
        }}
        clientId={clientId}
        sprintId={activeSprints[0]?.id}
        goals={goals.map((g: any) => ({ id: g.id, title: g.title }))}
        target={editingOutcome}
        mode={editingOutcome ? 'edit' : 'create'}
        onSuccess={() => {
          setEditingOutcome(null)
          refresh(queryKeys.targets.all)
        }}
      />

      <SprintFormModal
        open={sprintModalOpen}
        onOpenChange={open => {
          setSprintModalOpen(open)
          if (!open) setEditingSprint(null)
        }}
        clientId={clientId}
        sprint={editingSprint}
        mode={editingSprint ? 'edit' : 'create'}
        onSuccess={() => {
          setEditingSprint(null)
          refresh(queryKeys.sprints.all, queryKeys.targets.all)
        }}
      />

      <UnifiedCreationModal
        open={unifiedCreateOpen}
        onOpenChange={setUnifiedCreateOpen}
        clientId={clientId}
        goals={goals}
        sprints={activeSprints}
        onSuccess={() =>
          refresh(
            queryKeys.goals.all,
            queryKeys.targets.all,
            queryKeys.commitments.all,
            queryKeys.sprints.all,
          )
        }
        onCreateCommitment={() => {
          setUnifiedCreateOpen(false)
          setCommitmentCreateOpen(true)
        }}
      />

      <CommitmentCreatePanel
        isOpen={commitmentCreateOpen}
        onClose={() => setCommitmentCreateOpen(false)}
        clientId={clientId}
        onCreated={commitment => {
          setCommitmentCreateOpen(false)
          refresh(queryKeys.commitments.all, queryKeys.targets.all)
          setSelectedCommitmentId(commitment.id)
        }}
      />

      <CommitmentDetailPanel
        commitmentId={selectedCommitmentId}
        clientId={clientId}
        onClose={() => setSelectedCommitmentId(null)}
        onNavigate={setSelectedCommitmentId}
        onCommitmentUpdate={() =>
          refresh(queryKeys.commitments.all, queryKeys.targets.all)
        }
      />

      <AlertDialog
        open={deleteOpen}
        onOpenChange={open => {
          if (!open && !isDeleting) setDeleteOpen(false)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-vermillion-bg rounded-full">
                <AlertTriangle className="h-5 w-5 text-vermillion" />
              </div>
              <AlertDialogTitle>Delete {deleteCopy?.title}</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-ink-3">
                <p>
                  Are you sure you want to delete the {deleteCopy?.noun}{' '}
                  <span className="font-semibold text-ink">
                    &quot;{pendingDelete?.record?.title}&quot;
                  </span>
                  ?
                </p>
                {deleteCopy?.note && (
                  <div className="bg-ds-accent-bg border border-ds-accent rounded-lg p-3">
                    <p className="text-sm text-ds-accent">
                      <strong>Note:</strong> {deleteCopy.note}
                    </p>
                  </div>
                )}
                <p>{deleteCopy?.warning}</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => {
                e.preventDefault()
                handleDelete()
              }}
              disabled={isDeleting}
              className="bg-vermillion hover:bg-vermillion"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete {deleteCopy?.title}
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

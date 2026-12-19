'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { RichTextEditor } from '@/components/ui/rich-text-editor'
import { RichTextContent } from '@/components/ui/rich-text-content'
import { normalizeEditorHtml } from '@/lib/rich-text'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CommitmentService } from '@/services/commitment-service'
import { type CommitmentStatus, commitmentTypeLabels } from '@/types/commitment'
import { toast } from 'sonner'
import {
  Target,
  ChevronDown,
  ChevronRight,
  Edit2,
  Save,
  X,
  Circle,
  PlayCircle,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Loader2,
  Check,
  Trash2,
  FileEdit,
  Plus,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DueDateField } from '@/components/ui/due-date-field'
import { formatDateOnly } from '@/lib/date-utils'
import { cn } from '@/lib/utils'

interface CommitmentItemProps {
  commitment: any
  onUpdate: () => void
}

function CommitmentItem({ commitment, onUpdate }: CommitmentItemProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [isDiscarding, setIsDiscarding] = useState(false)
  // The API sends a calendar date (sometimes with a time part); keep the day.
  const savedDate: string | null = commitment.target_date
    ? String(commitment.target_date).slice(0, 10)
    : null
  const [editData, setEditData] = useState({
    title: commitment.title,
    description: commitment.description || '',
    status: commitment.status,
    target_date: savedDate,
  })

  const isDraft = commitment.status === 'draft'
  // A timeline event's or a milestone's dates are set where they live.
  const dateLocked = !!commitment.timeline_event || !!commitment.milestone

  // By When sits in the details, so editing opens them.
  const startEditing = () => {
    setIsEditing(true)
    setIsExpanded(true)
  }

  const byWhenField = !dateLocked && (
    <div className="max-w-xs">
      <DueDateField
        id={`by-when-${commitment.id}`}
        label="By When"
        value={editData.target_date}
        onChange={target_date => setEditData(d => ({ ...d, target_date }))}
      />
    </div>
  )

  const byWhenChip = savedDate && !isEditing && (
    <span
      className="flex-shrink-0 whitespace-nowrap text-xs text-app-secondary"
      data-testid="session-commitment-by-when"
    >
      By {formatDateOnly(savedDate, 'MMM d')}
    </span>
  )

  const handleSave = async () => {
    if (isSaving) return
    setIsSaving(true)
    try {
      const { target_date, ...fields } = editData
      await CommitmentService.updateCommitment(commitment.id, {
        ...fields,
        description: normalizeEditorHtml(editData.description),
        // Only when it changed: a moved due date is logged on the commitment.
        // null clears it, which the API accepts.
        ...(target_date !== savedDate
          ? { target_date: target_date as string | undefined }
          : {}),
      })
      toast.success('Commitment updated successfully')
      setIsEditing(false)
      onUpdate()
    } catch (error) {
      console.error('Error updating commitment:', error)
      toast.error('Failed to update commitment')
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setEditData({
      title: commitment.title,
      description: commitment.description || '',
      status: commitment.status,
      target_date: savedDate,
    })
    setIsEditing(false)
  }

  const handleConfirm = async () => {
    setIsConfirming(true)
    try {
      await CommitmentService.confirmCommitment(commitment.id)
      toast.success('Commitment accepted')
      onUpdate()
    } catch (error) {
      console.error('Error confirming commitment:', error)
      toast.error('Failed to accept commitment')
    } finally {
      setIsConfirming(false)
    }
  }

  const handleDiscard = async () => {
    setIsDiscarding(true)
    try {
      await CommitmentService.discardCommitment(commitment.id)
      toast.success('Commitment discarded')
      onUpdate()
    } catch (error) {
      console.error('Error discarding commitment:', error)
      toast.error('Failed to discard commitment')
    } finally {
      setIsDiscarding(false)
    }
  }

  const handleStatusChange = async (newStatus: string) => {
    try {
      await CommitmentService.updateCommitment(commitment.id, {
        status: newStatus as CommitmentStatus,
      })
      const statusLabels: Record<string, string> = {
        active: 'Committed',
        in_progress: 'In Progress',
        completed: 'Done',
      }
      toast.success(`Commitment moved to ${statusLabels[newStatus]}`)
      onUpdate()
    } catch (error) {
      console.error('Error updating commitment status:', error)
      toast.error('Failed to update commitment')
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-forest" />
      case 'in_progress':
        return <PlayCircle className="h-4 w-4 text-ds-accent" />
      case 'draft':
        return <FileEdit className="h-4 w-4 text-amber-token" />
      default:
        return <Circle className="h-4 w-4 text-app-secondary" />
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-forest bg-forest-bg border-forest '
      case 'in_progress':
        return 'text-ds-accent bg-ds-accent-bg border-ds-accent '
      case 'draft':
        return 'text-amber-token bg-amber-token-bg border-amber-token '
      default:
        return 'text-app-primary bg-app-surface border-app-border'
    }
  }

  // Draft commitment item - special styling with accept/reject buttons
  if (isDraft) {
    return (
      <div className="border border-amber-token rounded-lg overflow-hidden bg-amber-token-bg ">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="flex-shrink-0">
              <FileEdit className="h-4 w-4 text-amber-token" />
            </div>

            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="flex-shrink-0 p-0.5 hover:bg-amber-token-bg rounded transition-colors"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 text-amber-token " />
              ) : (
                <ChevronRight className="h-4 w-4 text-amber-token " />
              )}
            </button>

            {isEditing ? (
              <Input
                value={editData.title}
                onChange={e =>
                  setEditData({ ...editData, title: e.target.value })
                }
                className="flex-1 h-8 text-sm"
                placeholder="Commitment title"
              />
            ) : (
              <p className="text-sm font-medium flex-1 text-app-primary">
                {commitment.title}
              </p>
            )}
            {byWhenChip}

            <Badge
              variant="secondary"
              className="bg-amber-token-bg text-amber-token border-amber-token text-xs"
            >
              Draft
            </Badge>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {isEditing ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="h-7 px-2"
                >
                  <Save className="h-3 w-3" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCancel}
                  disabled={isSaving}
                  className="h-7 px-2"
                >
                  <X className="h-3 w-3" />
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleConfirm}
                  disabled={isConfirming || isDiscarding}
                  className="h-7 px-2 border-forest text-forest hover:bg-forest-bg hover:text-forest "
                  title="Accept commitment"
                >
                  {isConfirming ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={startEditing}
                  disabled={isConfirming || isDiscarding}
                  className="h-7 px-2"
                  title="Edit commitment"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDiscard}
                  disabled={isConfirming || isDiscarding}
                  className="h-7 px-2 border-vermillion text-vermillion hover:bg-vermillion-bg hover:text-vermillion "
                  title="Discard commitment"
                >
                  {isDiscarding ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Expanded Details */}
        {isExpanded && (
          <div className="px-3 pb-3 pt-1 space-y-3 border-t border-amber-token bg-amber-token-bg/50 ">
            {/* Description */}
            <div>
              <label className="text-xs font-semibold text-app-primary mb-1 block">
                Description
              </label>
              {isEditing ? (
                <RichTextEditor
                  content={editData.description}
                  onChange={description =>
                    setEditData(d => ({ ...d, description }))
                  }
                  onSave={handleSave}
                  minHeight="60px"
                  className="text-sm"
                  placeholder="Add description..."
                />
              ) : commitment.description ? (
                <RichTextContent
                  value={commitment.description}
                  className="text-sm text-app-secondary"
                />
              ) : (
                <p className="text-sm text-app-secondary">No description</p>
              )}
            </div>

            {isEditing && byWhenField}

            {/* Transcript Context for AI-extracted */}
            {commitment.transcript_context && (
              <div>
                <label className="text-xs font-semibold text-app-primary mb-1 block">
                  From Transcript
                </label>
                <p className="text-sm text-app-secondary italic bg-surface-1/50 p-2 rounded border border-amber-token ">
                  &ldquo;{commitment.transcript_context}&rdquo;
                </p>
              </div>
            )}

            {/* Additional Info */}
            <div className="flex flex-wrap gap-3 text-xs text-app-secondary">
              {commitment.priority && (
                <span>
                  Priority: <strong>{commitment.priority}</strong>
                </span>
              )}
              {commitment.target_date && (
                <span>
                  Due:{' '}
                  <strong>
                    {formatDateOnly(commitment.target_date, 'MMM d, yyyy')}
                  </strong>
                </span>
              )}
              {commitment.type && (
                <span>
                  Type:{' '}
                  <strong>
                    {commitmentTypeLabels[commitment.type] || commitment.type}
                  </strong>
                </span>
              )}
              {commitment.extraction_confidence && (
                <span>
                  Confidence:{' '}
                  <strong>
                    {Math.round(commitment.extraction_confidence * 100)}%
                  </strong>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  // Regular (non-draft) commitment item
  return (
    <div className="border border-app-border rounded-lg overflow-hidden">
      {/* Header - Always Visible */}
      <div className="flex items-center justify-between gap-2 p-3 hover:bg-app-surface transition-colors">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {/* Status Indicator Icon */}
          <div className="flex-shrink-0">
            {getStatusIcon(commitment.status)}
          </div>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex-shrink-0 p-0.5 hover:bg-app-border rounded transition-colors"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4 text-app-secondary" />
            ) : (
              <ChevronRight className="h-4 w-4 text-app-secondary" />
            )}
          </button>

          {isEditing ? (
            <Input
              value={editData.title}
              onChange={e =>
                setEditData({ ...editData, title: e.target.value })
              }
              className="flex-1 h-8 text-sm"
              placeholder="Commitment title"
            />
          ) : (
            <p
              className={cn(
                'text-sm font-medium flex-1',
                commitment.status === 'completed' &&
                  'line-through text-app-secondary',
              )}
            >
              {commitment.title}
            </p>
          )}
          {byWhenChip}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Status Selector */}
          <Select value={commitment.status} onValueChange={handleStatusChange}>
            <SelectTrigger
              className={cn(
                'h-8 w-[130px] text-xs border',
                getStatusColor(commitment.status),
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">
                <div className="flex items-center gap-2">
                  <Circle className="h-3 w-3" />
                  Committed
                </div>
              </SelectItem>
              <SelectItem value="in_progress">
                <div className="flex items-center gap-2">
                  <PlayCircle className="h-3 w-3" />
                  In Progress
                </div>
              </SelectItem>
              <SelectItem value="completed">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3 w-3" />
                  Done
                </div>
              </SelectItem>
            </SelectContent>
          </Select>

          {isEditing ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleSave}
                disabled={isSaving}
                className="h-7 px-2"
              >
                <Save className="h-3 w-3" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCancel}
                disabled={isSaving}
                className="h-7 px-2"
              >
                <X className="h-3 w-3" />
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={startEditing}
                className="h-7 px-2"
                title="Edit commitment"
              >
                <Edit2 className="h-3 w-3" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleDiscard}
                disabled={isDiscarding}
                className="h-7 px-2 text-ink-4 hover:text-vermillion hover:bg-vermillion-bg "
                title="Delete commitment"
              >
                {isDiscarding ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="h-3 w-3" />
                )}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Expanded Details */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-app-border bg-app-surface">
          {/* Description */}
          <div>
            <label className="text-xs font-semibold text-app-primary mb-1 block">
              Description
            </label>
            {isEditing ? (
              <RichTextEditor
                content={editData.description}
                onChange={description =>
                  setEditData(d => ({ ...d, description }))
                }
                onSave={handleSave}
                minHeight="60px"
                className="text-sm"
                placeholder="Add description..."
              />
            ) : commitment.description ? (
              <RichTextContent
                value={commitment.description}
                className="text-sm text-app-secondary"
              />
            ) : (
              <p className="text-sm text-app-secondary">No description</p>
            )}
          </div>

          {isEditing && byWhenField}

          {/* Additional Info */}
          <div className="flex flex-wrap gap-3 text-xs text-app-secondary">
            {commitment.priority && (
              <span>
                Priority: <strong>{commitment.priority}</strong>
              </span>
            )}
            {commitment.target_date && (
              <span>
                Due:{' '}
                <strong>
                  {formatDateOnly(commitment.target_date, 'MMM d, yyyy')}
                </strong>
              </span>
            )}
            {commitment.type && (
              <span>
                Type:{' '}
                <strong>
                  {commitmentTypeLabels[commitment.type] || commitment.type}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

interface SessionCommitmentsListProps {
  sessionId: string
  clientId?: string
  commitments: any[]
  onViewAll?: () => void
  onUpdate: () => void
  onCreateCommitment?: () => void
}

export function SessionCommitmentsList({
  sessionId,
  clientId,
  commitments,
  onViewAll,
  onUpdate,
  onCreateCommitment,
}: SessionCommitmentsListProps) {
  const [extracting, setExtracting] = useState(false)

  const handleExtractCommitments = async () => {
    setExtracting(true)
    try {
      const extracted = await CommitmentService.extractFromSession(
        sessionId,
        clientId,
      )
      if (extracted.length > 0) {
        toast.success(
          `Extracted ${extracted.length} commitment${extracted.length > 1 ? 's' : ''} from the session`,
        )
        onUpdate()
      } else {
        toast.info('No new commitments found in the transcript')
      }
    } catch (error) {
      console.error('Error extracting commitments:', error)
      toast.error('Failed to extract commitments from transcript')
    } finally {
      setExtracting(false)
    }
  }

  const draftCount = commitments.filter(c => c.status === 'draft').length
  const confirmedCount = commitments.filter(c => c.status !== 'draft').length

  return (
    <Card className="border-app-border shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-app-secondary" />
            <h3 className="text-sm font-semibold text-app-primary">
              Session Commitments
            </h3>
            {commitments.length > 0 && (
              <span className="text-xs text-app-secondary">
                ({commitments.length})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={handleExtractCommitments}
              disabled={extracting}
              variant="ghost"
              size="sm"
              className="text-xs text-app-secondary hover:text-app-primary"
            >
              {extracting ? (
                <>
                  <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                  Extracting...
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3 mr-1.5" />
                  Extract
                </>
              )}
            </Button>
            {clientId && onCreateCommitment && (
              <Button
                onClick={onCreateCommitment}
                size="sm"
                className="bg-app-primary hover:bg-app-primary/90 text-app-background text-xs"
              >
                <Plus className="h-3 w-3 mr-1.5" />
                Add
              </Button>
            )}
            {commitments.length > 0 && onViewAll && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onViewAll}
                className="text-xs text-app-secondary hover:text-app-primary"
              >
                View All
                <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        {commitments.length === 0 ? (
          <div className="text-center py-8">
            <Target className="h-10 w-10 mx-auto mb-3 text-app-secondary" />
            <p className="text-app-secondary text-sm">No commitments yet</p>
            <p className="text-xs text-app-secondary mt-1">
              Extract from transcript or add manually
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Draft Commitments */}
            {draftCount > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-amber-token rounded-full animate-pulse" />
                  <span className="text-xs font-medium text-app-secondary uppercase tracking-wide">
                    Pending Review ({draftCount})
                  </span>
                </div>
                {commitments
                  .filter(c => c.status === 'draft')
                  .map(commitment => (
                    <CommitmentItem
                      key={commitment.id}
                      commitment={commitment}
                      onUpdate={onUpdate}
                    />
                  ))}
              </div>
            )}

            {/* Confirmed Commitments */}
            {confirmedCount > 0 && (
              <div className="space-y-2">
                {draftCount > 0 && (
                  <div className="flex items-center gap-2 pt-2">
                    <span className="w-1.5 h-1.5 bg-app-secondary rounded-full" />
                    <span className="text-xs font-medium text-app-secondary uppercase tracking-wide">
                      Confirmed ({confirmedCount})
                    </span>
                  </div>
                )}
                {commitments
                  .filter(c => c.status !== 'draft')
                  .map(commitment => (
                    <CommitmentItem
                      key={commitment.id}
                      commitment={commitment}
                      onUpdate={onUpdate}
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

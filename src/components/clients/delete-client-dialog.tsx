'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Archive, Loader2, Trash2 } from 'lucide-react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ClientService } from '@/services/client-service'
import { useClientArchive } from '@/hooks/mutations/use-client-archive-mutations'

interface DeletableClient {
  id: string
  name: string
  has_portal_access?: boolean
  invitation_status?: 'not_invited' | 'invited' | 'accepted'
  archived_at?: string | null
}

interface DeleteClientDialogProps {
  client: DeletableClient | null | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The client is gone: leave the page, refresh the list. */
  onDeleted: (client: DeletableClient) => void
  /** The coach chose Archive instead. The archive toast is already shown. */
  onArchived?: (client: DeletableClient) => void
}

/**
 * The one confirmation for deleting a client.
 *
 * Delete removes everything under the profile, and for a client with their
 * own portal login that includes what they see there. A coach wiped a
 * coachee's portal this way, so for those clients the dialog says so, puts
 * Archive one click away, and keeps Delete disabled until the coach ticks
 * that they understand. The server enforces the same second step.
 */
export function DeleteClientDialog({
  client,
  open,
  onOpenChange,
  onDeleted,
  onArchived,
}: DeleteClientDialogProps) {
  const { archive } = useClientArchive()
  const [isDeleting, setIsDeleting] = useState(false)
  const [understood, setUnderstood] = useState(false)
  // The server can know about a login this page's copy of the client predates.
  const [serverSaysPortal, setServerSaysPortal] = useState(false)

  useEffect(() => {
    if (open) {
      setUnderstood(false)
      setServerSaysPortal(false)
    }
  }, [open, client?.id])

  const usesPortal =
    serverSaysPortal ||
    client?.has_portal_access === true ||
    client?.invitation_status === 'accepted'
  const canArchive = !!client && !client.archived_at
  const busy = isDeleting || archive.isPending

  const handleDelete = async () => {
    if (!client) return
    setIsDeleting(true)
    try {
      await ClientService.deleteClient(client.id, { force: usesPortal })
      onDeleted(client)
    } catch (error: any) {
      if (error?.detail?.code === 'client_has_portal_access') {
        // Show the warning and ask again; nothing was deleted.
        setServerSaysPortal(true)
        setUnderstood(false)
      } else {
        toast.error('Failed to delete client', {
          description:
            error instanceof Error ? error.message : 'Please try again later',
        })
      }
    } finally {
      setIsDeleting(false)
    }
  }

  const handleArchive = () => {
    if (!client) return
    archive.mutate(
      { clientId: client.id, name: client.name },
      {
        onSuccess: () => {
          onOpenChange(false)
          onArchived?.(client)
        },
      },
    )
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={next => {
        // Prevent closing mid-request
        if (!busy) onOpenChange(next)
      }}
    >
      <AlertDialogContent data-testid="delete-client-dialog">
        <AlertDialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-vermillion-bg rounded-full">
              <AlertTriangle className="h-5 w-5 text-vermillion" />
            </div>
            <AlertDialogTitle>Delete Client</AlertDialogTitle>
          </div>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-ink-2">
              <p>
                Are you sure you want to delete <strong>{client?.name}</strong>?
              </p>

              {usesPortal && (
                <div
                  data-testid="delete-client-portal-warning"
                  className="rounded-lg border border-vermillion bg-vermillion-bg p-3 space-y-2"
                >
                  <p className="font-medium text-vermillion">
                    {client?.name} has their own portal login.
                  </p>
                  <p className="text-ink-2">
                    Deleting removes their vision, commitments and sessions
                    there too, and they cannot get them back. Archiving hides
                    them from your lists and deletes nothing.
                  </p>
                </div>
              )}

              <p className="text-vermillion font-medium">
                This action cannot be undone. This will permanently delete:
              </p>
              <ul className="space-y-1 ml-4">
                <li>• All coaching sessions and transcripts</li>
                <li>• Session insights and analysis</li>
                <li>• Client persona and knowledge base</li>
                <li>• Vision, sprints and commitments</li>
                <li>• Portal invitations and access</li>
              </ul>

              {!usesPortal && canArchive && (
                <p className="text-ink-3">
                  To keep their history, archive the client instead.
                </p>
              )}

              {usesPortal && (
                <label className="flex items-start gap-2 pt-1 text-ink">
                  <Checkbox
                    data-testid="delete-client-understood"
                    checked={understood}
                    onCheckedChange={value => setUnderstood(value === true)}
                    disabled={busy}
                    className="mt-0.5"
                  />
                  <span>
                    I understand {client?.name} will lose their own portal data.
                  </span>
                </label>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          {canArchive && (
            <Button
              type="button"
              variant={usesPortal ? 'default' : 'outline'}
              data-testid="delete-client-archive"
              onClick={handleArchive}
              disabled={busy}
            >
              {archive.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Archive className="h-4 w-4 mr-2" />
              )}
              Archive instead
            </Button>
          )}
          <Button
            type="button"
            data-testid="delete-client-confirm"
            onClick={handleDelete}
            disabled={busy || (usesPortal && !understood)}
            className="bg-vermillion hover:bg-vermillion text-ink-on-dark"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Client
              </>
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

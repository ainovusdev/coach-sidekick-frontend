'use client'

/**
 * MeetingOverlay: the frame for anything the coach brings up over the live
 * meeting screen (the client's board, the session prep).
 *
 * The meeting screen stays about notes and AI suggestions; an overlay comes up
 * when asked for, and closing it drops the coach back into the note they were
 * writing.
 *
 * A plain fixed layer, on purpose. The board's drawers render inline as
 * `position: fixed`, so nothing here may carry a transform or a filter (either
 * would re-anchor them to this frame), and a modal Radix dialog would switch
 * pointer events off for popups portaled to the body (the @mention list).
 *
 * Mounted on first open and then kept, hidden, so reopening is instant and
 * whatever is inside is where the coach left it.
 */

import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Sparkles, X } from 'lucide-react'
import { ParticipantSelector } from '@/components/group-session/participant-selector'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { GroupSessionParticipant } from '@/types/group-session'

export interface MeetingOverlayChrome {
  open: boolean
  onClose: () => void
  /** Group sessions: the people in the call, and whose view is showing. */
  participants?: GroupSessionParticipant[]
  selectedParticipantId?: string | null
  onSelectParticipant?: (clientId: string | null) => void
  /** AI suggestions arrived behind the overlay. */
  hasNewSuggestions?: boolean
  /** The session finished processing; the summary waits for the overlay. */
  sessionSaved?: boolean
}

interface MeetingOverlayProps extends MeetingOverlayChrome {
  testId: string
  /** `full` fills the screen; `dialog` is a centred window sized to reading. */
  size: 'full' | 'dialog'
  icon: React.ReactNode
  title: string
  /** How the session-saved notice names this overlay: "the board". */
  closeNoun: string
  /**
   * True while something inside holds Escape for itself (a drawer the content
   * opened). The overlay then leaves the key alone.
   */
  layerOpenRef?: RefObject<boolean>
  children: React.ReactNode
}

export function MeetingOverlay({
  open,
  onClose,
  participants = [],
  selectedParticipantId = null,
  onSelectParticipant,
  hasNewSuggestions,
  sessionSaved,
  testId,
  size,
  icon,
  title,
  closeNoun,
  layerOpenRef,
  children,
}: MeetingOverlayProps) {
  const [everOpened, setEverOpened] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  if (open && !everOpened) setEverOpened(true)

  // Take focus on open. (The page hands it back on close; it knows where
  // focus was before.)
  useEffect(() => {
    if (open) panelRef.current?.focus()
  }, [open])

  // Escape closes the overlay only when nothing inside it took the key. Radix
  // layers mark the event handled; the board's own drawers listen on the
  // document like this does, in no fixed order, so whether one was open is
  // read on the way down, before any of them can close.
  useEffect(() => {
    if (!open) return
    let layerWasOpen = false
    const onCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') layerWasOpen = !!layerOpenRef?.current
    }
    const onBubble = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || layerWasOpen) return
      onCloseRef.current()
    }
    document.addEventListener('keydown', onCapture, true)
    document.addEventListener('keydown', onBubble)
    return () => {
      document.removeEventListener('keydown', onCapture, true)
      document.removeEventListener('keydown', onBubble)
    }
  }, [open, layerOpenRef])

  if (!everOpened || typeof document === 'undefined') return null

  const panel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-line bg-paper shadow-2xl outline-none',
        size === 'full'
          ? 'absolute inset-3'
          : 'pointer-events-auto h-[720px] max-h-full w-full max-w-6xl',
      )}
    >
      <div className="flex flex-shrink-0 items-center gap-3 border-b border-line bg-surface-1 px-4 py-2.5">
        <span className="flex-shrink-0 text-ink-3">{icon}</span>
        <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>

        {participants.length > 1 && onSelectParticipant && (
          <>
            <div className="h-5 w-px flex-shrink-0 bg-line" />
            <ParticipantSelector
              participants={participants}
              selectedId={selectedParticipantId}
              onSelect={onSelectParticipant}
            />
          </>
        )}

        <div className="ml-auto flex flex-shrink-0 items-center gap-2">
          {sessionSaved ? (
            <>
              <span className="flex items-center gap-1.5 text-xs text-ink-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-forest" />
                Session saved. The summary opens when you close {closeNoun}.
              </span>
              <Button size="sm" className="h-8 text-xs" onClick={onClose}>
                Go to summary
              </Button>
            </>
          ) : (
            hasNewSuggestions && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 border-ds-accent text-xs text-ds-accent"
                onClick={onClose}
              >
                <Sparkles className="h-3.5 w-3.5" />
                New AI suggestions
              </Button>
            )
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-xs text-ink-3"
            onClick={onClose}
            aria-label={`Close ${closeNoun}`}
          >
            <kbd className="rounded border border-line bg-surface-3 px-1.5 py-0.5 font-sans text-[10px] text-ink-3">
              Esc
            </kbd>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )

  return createPortal(
    <div
      data-testid={testId}
      data-open={open ? 'true' : 'false'}
      className={cn(
        'fixed inset-0 z-40',
        open ? 'animate-in fade-in duration-150' : 'hidden',
      )}
    >
      <div className="absolute inset-0 bg-overlay" onClick={onClose} />
      {size === 'full' ? (
        panel
      ) : (
        // Centred without a transform; clicks beside the window reach the
        // backdrop underneath.
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3">
          {panel}
        </div>
      )}
    </div>,
    document.body,
  )
}

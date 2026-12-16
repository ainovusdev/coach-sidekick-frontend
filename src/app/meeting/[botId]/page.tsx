'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import posthog from 'posthog-js'
import { queryKeys } from '@/lib/query-client'
import { toast } from 'sonner'
import { MeetingLoading } from '@/components/meeting/meeting-loading'
import { MeetingError } from '@/components/meeting/meeting-error'
import { BatchSaveStatus } from '@/components/meeting/batch-save-status'
import { useLivePrepAnswers } from '@/hooks/queries/use-questionnaire'
import { useMeetingData } from './hooks/use-meeting-data'
import MeetingHeader from './components/meeting-header'
import { LiveStatusBanner } from './components/live-status-banner'
import MeetingPanels from './components/meeting-panels'

/** What the coach can bring up over the meeting screen. */
export type MeetingOverlayName = 'board' | 'prep'

/**
 * Prep opens by itself only as the coach arrives. Answers that turn up later
 * (the client finishing the form mid-call) light the button instead.
 */
const AUTO_OPEN_WINDOW_MS = 15_000

export default function MeetingPage() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const botId = params.botId as string
  const hasShownProcessingToast = useRef(false)
  const hasShownCompletionToast = useRef(false)
  const sessionIdRef = useRef<string | null>(null)
  const completedSessionIdRef = useRef<string | null>(null)
  // The client's board, or the session prep, over the meeting screen. The
  // screen itself stays about notes and suggestions; these come up when asked
  // for (prep also once on arrival, when the client has answered).
  const [overlay, setOverlay] = useState<MeetingOverlayName | null>(null)
  const overlayRef = useRef(overlay)
  overlayRef.current = overlay
  // The session finished processing while an overlay was up: hold the
  // redirect until it closes rather than pull the coach out mid-edit.
  const [summaryHeld, setSummaryHeld] = useState(false)
  // Where the keyboard was when an overlay came up (usually the notes
  // editor), so closing it drops the coach back mid-sentence.
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const arrivedAtRef = useRef(Date.now())
  // The coach has started typing: nothing opens over them uninvited.
  const hasTypedRef = useRef(false)

  const {
    bot,
    transcript,
    loading,
    error,
    sessionId,
    clientId,
    clientName,
    isGroupSession,
    callType,
    stopBot,
    isStoppingBot,
    isMeetingEnded,
    isSessionCompleted,
    completedSessionId,
  } = useMeetingData({ botId })

  // Keep refs updated with latest values
  useEffect(() => {
    sessionIdRef.current = sessionId
  }, [sessionId])

  useEffect(() => {
    completedSessionIdRef.current = completedSessionId
  }, [completedSessionId])

  // Show "processing" toast when meeting ends (bot:status received)
  useEffect(() => {
    if (
      isMeetingEnded &&
      !isSessionCompleted &&
      !hasShownProcessingToast.current
    ) {
      hasShownProcessingToast.current = true
      toast.success('Meeting ended. Processing session...')
    }
  }, [isMeetingEnded, isSessionCompleted])

  // Use replace() instead of push() so the meeting page is not in the history stack
  // This allows the back button on session details to go to client profile, not meeting page
  const goToSummary = () => {
    const redirectSessionId =
      completedSessionIdRef.current || sessionIdRef.current
    if (redirectSessionId) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.sessions.detail(redirectSessionId),
      })
      if (isGroupSession) {
        router.replace(`/sessions/group/${redirectSessionId}`)
      } else {
        router.replace(`/sessions/${redirectSessionId}`)
      }
    } else {
      router.replace('/')
    }
  }

  // Auto-redirect when session processing is complete (session:completed received)
  useEffect(() => {
    if (isSessionCompleted && !hasShownCompletionToast.current) {
      hasShownCompletionToast.current = true

      // No toast here: the overlay says it in its own header, and a toast
      // would sit on top of the button that takes the coach to the summary.
      if (overlayRef.current) {
        setSummaryHeld(true)
        return
      }

      toast.success('Session saved! Redirecting to summary...')

      // Short delay before redirect since processing is already done
      setTimeout(() => {
        if (overlayRef.current) setSummaryHeld(true)
        else goToSummary()
      }, 1500)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSessionCompleted])

  useEffect(() => {
    if (summaryHeld && !overlay) goToSummary()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryHeld, overlay])

  useEffect(() => {
    if (overlay) return
    const el = returnFocusRef.current
    returnFocusRef.current = null
    if (el && el !== document.body && el.isConnected) el.focus()
  }, [overlay])

  const overlaysAvailable = !!clientId || isGroupSession

  const openOverlay = useCallback(
    (name: MeetingOverlayName, via: 'button' | 'shortcut' | 'auto') => {
      // Read before the page goes inert, which blurs whatever had focus.
      // Switching from one overlay to the other keeps the original.
      if (!overlayRef.current) {
        returnFocusRef.current = document.activeElement as HTMLElement | null
      }
      setOverlay(name)
      posthog.capture(
        name === 'board' ? 'live_board_opened' : 'live_prep_opened',
        {
          bot_id: botId,
          session_id: sessionIdRef.current,
          client_id: clientId ?? null,
          via,
        },
      )
    },
    [botId, clientId],
  )

  // Alt/Option+B is the board, Alt/Option+P is prep: open, close, or switch,
  // from anywhere, the notes editor included. Matched on the physical key:
  // with Option held, macOS reports "∫" and "π" as the keys.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const name: MeetingOverlayName | null =
        e.code === 'KeyB' ? 'board' : e.code === 'KeyP' ? 'prep' : null
      const isShortcut =
        !!name && e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey
      if (!isShortcut) {
        // A bare modifier is not typing; anything else is.
        if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') {
          hasTypedRef.current = true
        }
        return
      }
      if (!overlaysAvailable || e.repeat) return
      e.preventDefault()
      if (overlayRef.current === name) setOverlay(null)
      else openOverlay(name, 'shortcut')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [overlaysAvailable, openOverlay])

  // The client's pre-session answers for this session (1:1 only; a group
  // session has none). They light the Prep button, and on arrival they open
  // prep once, because "I couldn't find the answers" was the whole complaint.
  const prepAnswers = useLivePrepAnswers(
    sessionId ?? undefined,
    isGroupSession ? undefined : (clientId ?? undefined),
  )
  const hasPrepAnswers = prepAnswers.hasAnswers
  useEffect(() => {
    if (!sessionId || !hasPrepAnswers) return
    if (overlayRef.current || isMeetingEnded || hasTypedRef.current) return
    if (Date.now() - arrivedAtRef.current > AUTO_OPEN_WINDOW_MS) return
    // Once per session: a reload mid-call must not cover the notes again.
    const key = `live-prep-opened:${sessionId}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch {
      // No storage (private mode): opening on each load is the lesser evil.
    }
    openOverlay('prep', 'auto')
  }, [sessionId, hasPrepAnswers, isMeetingEnded, openOverlay])

  const handleStopBot = async () => {
    if (!bot) return

    try {
      const success = await stopBot(bot.id, sessionId || undefined)
      if (success) {
        posthog.capture('session_bot_stopped', {
          bot_id: bot.id,
          session_id: sessionId ?? null,
          client_id: clientId ?? null,
        })
        toast.success(
          'Bot stopped successfully! Redirecting to session details...',
        )
        setTimeout(() => {
          // Navigate to session details page if sessionId exists, otherwise go to dashboard
          // Use replace() so the meeting page is not in the history stack
          if (sessionId) {
            queryClient.invalidateQueries({
              queryKey: queryKeys.sessions.detail(sessionId),
            })
            if (isGroupSession) {
              router.replace(`/sessions/group/${sessionId}`)
            } else {
              router.replace(`/sessions/${sessionId}`)
            }
          } else {
            router.replace('/')
          }
        }, 2000)
      } else {
        toast.error('Failed to stop bot. Please try again.')
      }
    } catch (error) {
      console.error('Error stopping bot:', error)
      toast.error('Failed to stop bot. Please try again.')
    }
  }

  if (loading) {
    return <MeetingLoading />
  }

  if (error) {
    return <MeetingError error={error} />
  }

  return (
    <div
      className="h-screen  flex flex-col overflow-hidden"
      // An overlay is portaled to the body; what sits behind it steps out of
      // the tab order and stays mounted, draft note and all.
      inert={overlay !== null}
    >
      <div className="flex-shrink-0 z-10">
        <MeetingHeader
          bot={bot}
          isStoppingBot={isStoppingBot}
          sessionId={sessionId}
          clientId={clientId}
          clientName={clientName}
          isGroupSession={isGroupSession}
          callType={callType}
          onStopBot={handleStopBot}
          onNavigateBack={() => router.push('/')}
          onOpenBoard={
            overlaysAvailable ? () => openOverlay('board', 'button') : undefined
          }
          onOpenPrep={
            overlaysAvailable ? () => openOverlay('prep', 'button') : undefined
          }
          prepHasAnswers={hasPrepAnswers}
        />
        <LiveStatusBanner
          bot={bot}
          transcriptCount={transcript.length}
          isMeetingEnded={isMeetingEnded}
        />
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 flex flex-col w-full px-4 py-3 overflow-hidden">
          <div className="flex-1 overflow-hidden">
            <MeetingPanels
              transcript={transcript}
              botId={botId}
              sessionId={sessionId || undefined}
              clientId={clientId || undefined}
              clientName={clientName || undefined}
              isGroupSession={isGroupSession}
              isMeetingEnded={isMeetingEnded}
              overlay={overlay}
              onCloseOverlay={() => setOverlay(null)}
              sessionSaved={summaryHeld}
            />
          </div>
        </div>
      </div>
      <div className="flex-shrink-0 border-t border-line bg-surface-1/80 backdrop-blur-sm z-10">
        <BatchSaveStatus botId={botId} sessionId={sessionId} minimal={true} />
      </div>
    </div>
  )
}

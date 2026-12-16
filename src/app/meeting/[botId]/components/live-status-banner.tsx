'use client'

import { useEffect, useState } from 'react'
import posthog from 'posthog-js'
import { Captions, DoorOpen, X } from 'lucide-react'
import type { Bot } from '@/types/meeting'
import {
  liveStatusKind,
  msUntilCaptionsWarning,
  type LiveStatusKind,
} from '@/lib/bot-session-state'

interface LiveStatusBannerProps {
  bot: Bot | null
  transcriptCount: number
  isMeetingEnded: boolean
}

const dismissedKey = (botId: string) =>
  `live-captions-banner-dismissed:${botId}`

/**
 * Says so when the bot is in the call's waiting room, or is recording a call
 * whose captions are off. Both look like a quiet, working live page otherwise.
 */
export function LiveStatusBanner({
  bot,
  transcriptCount,
  isMeetingEnded,
}: LiveStatusBannerProps) {
  const [now, setNow] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState(false)
  const botId = bot?.id

  useEffect(() => {
    if (!botId) return
    try {
      setDismissed(sessionStorage.getItem(dismissedKey(botId)) === '1')
    } catch {
      // Storage can be unavailable; the banner then just cannot stay dismissed.
    }
  }, [botId])

  // The captions warning is due at a known moment: wake up then.
  const wait = msUntilCaptionsWarning(bot, transcriptCount, now)
  useEffect(() => {
    if (wait === null) return
    const timer = setTimeout(() => setNow(Date.now()), wait + 250)
    return () => clearTimeout(timer)
  }, [wait])

  const kind: LiveStatusKind | null = isMeetingEnded
    ? null
    : liveStatusKind(bot, transcriptCount, now)
  const shown = kind === 'no_captions' && dismissed ? null : kind

  useEffect(() => {
    if (shown) posthog.capture('live_status_banner_shown', { kind: shown })
  }, [shown])

  if (!shown) return null

  if (shown === 'waiting_room') {
    return (
      <div
        role="status"
        data-testid="live-status-banner"
        data-kind="waiting_room"
        className="flex items-start gap-3 border-b border-line bg-amber-token-bg px-4 py-2.5"
      >
        <DoorOpen
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-token"
          aria-hidden
        />
        <p className="text-sm text-ink">
          <span className="font-semibold">
            Sidekick is waiting to be let in.
          </span>{' '}
          Admit it from the participants list in your meeting. Nothing is
          recorded until then.
        </p>
      </div>
    )
  }

  return (
    <div
      role="status"
      data-testid="live-status-banner"
      data-kind="no_captions"
      className="flex items-start gap-3 border-b border-line bg-amber-token-bg px-4 py-2.5"
    >
      <Captions
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-token"
        aria-hidden
      />
      <div className="min-w-0 flex-1 text-sm text-ink">
        <p>
          <span className="font-semibold">No live transcript yet.</span> If
          people are talking, captions are off for this meeting, so the live
          transcript and suggestions won&apos;t appear. The call is still being
          recorded and will be transcribed when it ends.
        </p>
        <details className="mt-1">
          <summary className="cursor-pointer text-ink-2 underline-offset-2 hover:underline">
            Turn captions on in Zoom
          </summary>
          <p className="mt-1 text-ink-2">
            As the host, choose{' '}
            <span className="font-medium">Show captions</span> (CC) in the Zoom
            toolbar. If it isn&apos;t there, sign in at zoom.us, open Settings,
            turn on <span className="font-medium">Automated captions</span>, and
            start the meeting again.
          </p>
        </details>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        className="rounded p-1 text-ink-3 hover:bg-surface-3 hover:text-ink"
        onClick={() => {
          setDismissed(true)
          try {
            if (botId) sessionStorage.setItem(dismissedKey(botId), '1')
          } catch {
            // See above.
          }
        }}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}

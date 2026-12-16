'use client'

import { Info, Loader2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import type {
  EmptyBotSessionState,
  NeverRecordedReason,
} from '@/lib/bot-session-state'

const NEVER_RECORDED_REASON: Record<NeverRecordedReason, string> = {
  waiting_room:
    'It was left in the waiting room and nobody admitted it before the meeting ended.',
  noone_joined: 'Nobody else joined the meeting while it was there.',
  permission_denied: 'The host did not allow it to record.',
  could_not_join: 'It could not join with the meeting link it was given.',
  left_early: 'It left before any recording started.',
}

interface BotOutcomeNoticeProps {
  state: EmptyBotSessionState
  /** Whether the upload option is offered right below this notice. */
  canUpload: boolean
}

/** Explains a finished bot session that has no transcript. */
export function BotOutcomeNotice({ state, canUpload }: BotOutcomeNoticeProps) {
  if (state.kind === 'checking' || state.kind === 'transcribing') {
    return (
      <Card
        className="max-w-2xl mx-auto border-line shadow-sm"
        data-testid="bot-outcome-notice"
        data-kind={state.kind}
      >
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-surface-2">
            <Loader2 className="h-7 w-7 animate-spin text-ink-3" aria-hidden />
          </div>
          <h3 className="mb-2 text-lg font-semibold text-ink" role="status">
            {state.kind === 'checking'
              ? 'Checking the recording'
              : 'Transcribing from the recording'}
          </h3>
          <p className="max-w-sm text-sm text-ink-3">
            {state.kind === 'checking'
              ? 'No transcript came through during the call. Sidekick is checking what was recorded.'
              : 'Captions were off in this call, so Sidekick is transcribing the recording instead. The transcript, summary and analysis usually appear within a few minutes. You can leave this page.'}
          </p>
        </CardContent>
      </Card>
    )
  }

  const upload = canUpload
    ? ' If you have your own recording or transcript of the call, upload it below.'
    : ''
  const [title, body] =
    state.kind === 'never_recorded'
      ? [
          'Sidekick never got into this meeting, so nothing was recorded',
          NEVER_RECORDED_REASON[state.reason] ??
            NEVER_RECORDED_REASON.left_early,
        ]
      : state.kind === 'no_speech'
        ? [
            'The recording has no speech to transcribe',
            'Sidekick was in the call, but nobody spoke while it was recording.',
          ]
        : [
            "We couldn't transcribe this recording automatically",
            'Captions were off in this call and the recording could not be transcribed afterwards.',
          ]

  return (
    <div
      className="max-w-2xl mx-auto mb-4 flex items-start gap-3 rounded-lg border border-line bg-amber-token-bg px-4 py-3"
      role="status"
      data-testid="bot-outcome-notice"
      data-kind={state.kind}
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-token" aria-hidden />
      <div className="text-sm text-ink">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-ink-2">
          {body}
          {upload}
        </p>
      </div>
    </div>
  )
}

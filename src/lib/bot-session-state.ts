/**
 * What to tell a coach when the meeting bot is not producing a transcript.
 *
 * Two things go wrong often enough to say out loud. The bot can sit in the
 * meeting's waiting room, recording nothing, until someone admits it. And on
 * Zoom the bot reads the meeting's own captions, so with captions off it
 * records the call but has no words: the backend then transcribes the
 * recording after the call (`session_metadata.transcript_recovery`), or, when
 * the bot never recorded, says why (`session_metadata.bot_outcome`).
 */

/** How long a recording may run with no transcript line before we say so. */
export const CAPTIONS_GRACE_MS = 3 * 60 * 1000
/**
 * How long after a call a session with no verdict yet is still shown as being
 * checked. The backend writes one within about three minutes.
 */
const VERDICT_WINDOW_MS = 5 * 60 * 1000
/** How long the summary may take to follow a recovered transcript. */
const SUMMARY_WINDOW_MS = 15 * 60 * 1000

export type LiveStatusKind = 'waiting_room' | 'no_captions'

export function liveStatusKind(
  bot: { status?: string; status_since?: string } | null,
  transcriptCount: number,
  now: number,
): LiveStatusKind | null {
  const status = bot?.status?.toLowerCase()
  if (!status || transcriptCount > 0) return null
  if (status === 'in_waiting_room') return 'waiting_room'
  if (status === 'in_call_recording' && bot?.status_since) {
    const since = new Date(bot.status_since).getTime()
    if (Number.isFinite(since) && now - since >= CAPTIONS_GRACE_MS)
      return 'no_captions'
  }
  return null
}

/** Milliseconds until `liveStatusKind` could change by time alone, or null. */
export function msUntilCaptionsWarning(
  bot: { status?: string; status_since?: string } | null,
  transcriptCount: number,
  now: number,
): number | null {
  if (transcriptCount > 0 || bot?.status?.toLowerCase() !== 'in_call_recording')
    return null
  const since = bot.status_since ? new Date(bot.status_since).getTime() : NaN
  if (!Number.isFinite(since)) return null
  const left = since + CAPTIONS_GRACE_MS - now
  return left > 0 ? left : null
}

export type NeverRecordedReason =
  | 'waiting_room'
  | 'noone_joined'
  | 'permission_denied'
  | 'could_not_join'
  | 'left_early'

export type EmptyBotSessionState =
  /** The call just ended and the backend has not said what the bot captured. */
  | { kind: 'checking' }
  /** Being transcribed from the recording. */
  | { kind: 'transcribing' }
  | { kind: 'never_recorded'; reason: NeverRecordedReason }
  /** Recorded, but there was no speech in it. */
  | { kind: 'no_speech' }
  /** Recorded, and we could not get a transcript out of it. */
  | { kind: 'recovery_failed' }

interface SessionLike {
  status?: string
  bot_id?: string | null
  ended_at?: string | null
  session_metadata?: Record<string, any> | null
}

/**
 * Why a finished bot session has no transcript, when we know. Null for every
 * other session, and for one we know nothing about.
 */
export function emptyBotSessionState(
  session: SessionLike | null | undefined,
  hasTranscripts: boolean,
  now: number = Date.now(),
): EmptyBotSessionState | null {
  if (!session?.bot_id || hasTranscripts) return null
  if (session.status !== 'completed' && session.status !== 'ended') return null
  const metadata = session.session_metadata ?? {}

  // Rows for recurring meetings are reused: only state about this bot counts.
  const outcome = metadata.bot_outcome
  if (outcome?.bot_id === session.bot_id && outcome.code === 'never_recorded')
    return { kind: 'never_recorded', reason: outcome.reason ?? 'left_early' }

  const recovery = metadata.transcript_recovery
  if (recovery?.bot_id === session.bot_id) {
    switch (recovery.state) {
      case 'requested':
        return { kind: 'transcribing' }
      case 'empty':
      case 'too_short':
        return { kind: 'no_speech' }
      case 'failed':
        // The first failure is retried by the backend within the half hour.
        return (recovery.attempts ?? 0) >= 2
          ? { kind: 'recovery_failed' }
          : { kind: 'transcribing' }
      case 'expired':
        return { kind: 'recovery_failed' }
      default:
        return null
    }
  }

  // Just ended: the backend has not written its verdict yet.
  if (session.ended_at) {
    // Naive timestamps from the API are UTC.
    const raw = session.ended_at
    const ended = new Date(
      /[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`,
    ).getTime()
    if (Number.isFinite(ended) && now - ended < VERDICT_WINDOW_MS)
      return { kind: 'checking' }
  }
  return null
}

/** True while the session page should keep re-reading the session. */
export function isAwaitingBotVerdict(
  state: EmptyBotSessionState | null,
): boolean {
  return state?.kind === 'checking' || state?.kind === 'transcribing'
}

/**
 * A recovered transcript has just been imported and the summary is not there
 * yet: the backend pipeline is still writing it.
 */
export function isRecoveredSummaryPending(
  session: (SessionLike & { summary?: string | null }) | null | undefined,
  now: number = Date.now(),
): boolean {
  const recovery = session?.session_metadata?.transcript_recovery
  if (!recovery || recovery.bot_id !== session?.bot_id) return false
  if (recovery.state !== 'done' || session?.summary) return false
  const done = new Date(recovery.completed_at ?? '').getTime()
  return Number.isFinite(done) && now - done < SUMMARY_WINDOW_MS
}

/** True when this session's transcript was made from the recording afterwards. */
export function wasTranscribedFromRecording(
  session: SessionLike | null | undefined,
): boolean {
  const recovery = session?.session_metadata?.transcript_recovery
  return recovery?.state === 'done' && recovery.bot_id === session?.bot_id
}

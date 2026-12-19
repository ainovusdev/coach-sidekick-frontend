/**
 * Waiting for a session's analysis to arrive without a page reload.
 *
 * When a recorded session ends, the backend analyses it in the background and
 * stores the result a few minutes later. The session page used to read the
 * analysis once: opened in between, it either showed nothing until the coach
 * refreshed, or started a second analysis of its own next to the backend's.
 */
import type { FullAnalysisResponse } from '@/services/analysis-service'

/** How often the page looks for an analysis it is waiting for. */
export const ANALYSIS_POLL_MS = 20_000

/** Stop looking after this long; the Generate button remains. */
export const ANALYSIS_POLL_MAX_MS = 15 * 60_000

/**
 * How long after a session ends the backend's own analysis is given before the
 * page starts one itself. The background run normally lands within a couple of
 * minutes; a run that failed is replaced by the page's after this.
 */
export const PIPELINE_GRACE_MS = 5 * 60_000

/**
 * True for an analysis worth showing. A row that only holds the wins and
 * commitments placeholder (no insights, no `analysis_version`) is not one.
 */
export function isRealAnalysis(
  analysis: FullAnalysisResponse | null | undefined,
): boolean {
  return (
    !!analysis && (!!analysis.insights || !!analysis.coaching?.analysis_version)
  )
}

/**
 * Until when (epoch ms) the backend's analysis may still be running, or null
 * when the session did not just end (no end time, or it ended long ago).
 */
export function pipelineGraceUntil(
  endedAt: string | null | undefined,
  now: number = Date.now(),
): number | null {
  if (!endedAt) return null
  const ended = new Date(endedAt).getTime()
  if (Number.isNaN(ended)) return null
  const until = ended + PIPELINE_GRACE_MS
  // An end time in the future is not a session that just ended.
  return now < until && ended <= now ? until : null
}

import { ApiClient } from '@/lib/api-client'
import type { ProficiencyCriterionKey } from '@/config/proficiency-rubric'

const BACKEND_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

export interface SessionSentiment {
  overall: string
  score: number
  progression?: string
  emotions: string[]
  engagement: string
  energy_level: string
}

export interface SessionPatterns {
  thinking_patterns?: string[]
  language_patterns?: string[]
  obstacles?: string[]
  strengths?: string[]
}

export interface SessionRecommendations {
  next_session_focus?: string[]
  follow_up_questions?: string[]
  suggested_resources?: string[]
}

export interface SessionMetadata {
  word_count?: number
  speaker_balance?: string
  session_phase?: string
  coaching_style?: string
}

export interface SessionInsights {
  session_id: string
  timestamp: string
  summary: string
  topics: string[]
  keywords: string[]
  sentiment: SessionSentiment
  insights: string[]
  action_items: string[]
  patterns: SessionPatterns
  recommendations: SessionRecommendations
  metadata: SessionMetadata
  processing_time_ms: number
}

export interface CoachingScores {
  // Meta Performance Framework criteria
  maximum_value: number
  intuitive_fence: number
  integrity: number
  inquiry_vs_insight: number
  listening: number
  reinvention: number
  energy: number
  disruption: number
  overall?: number
  // Legacy fields (backward compat with old analyses)
  [key: string]: number | undefined
}

// The Meta-Performance overall: the stored `overall`, else the mean of the
// criteria (rows saved before the backend stored it). Undefined when there are
// no scores, so callers never show a fake 0.0.
export function metaOverallScore(
  scores: CoachingScores | null | undefined,
): number | undefined {
  if (!scores) return undefined
  if (typeof scores.overall === 'number') return scores.overall
  const values = Object.entries(scores)
    .filter(([key, v]) => key !== 'overall' && typeof v === 'number')
    .map(([, v]) => v as number)
  return values.length > 0
    ? values.reduce((sum, v) => sum + v, 0) / values.length
    : undefined
}

export interface GOLIVEScores {
  growth: number
  ownership: number
  love: number
  integrity: number
  vision: number
  energy: number
}

// ---- Proficiency Ladder rubric (trainee vs graduate, 7-rung) ----
// Runs alongside the Meta-Performance scores above. `score`/`overall` may be
// negative (graduates below the bar) or exceed the rung (trainees above it).
export interface ProficiencyCriterionScore {
  rung: number // 1 (Ineffective) .. 7 (Elite)
  score: number
  justification?: string
  evidence?: string | null
}

export interface ProficiencyScores {
  maximum_value: ProficiencyCriterionScore
  expansion: ProficiencyCriterionScore
  integrity: ProficiencyCriterionScore
  agency: ProficiencyCriterionScore
  listening: ProficiencyCriterionScore
  reinvention: ProficiencyCriterionScore
  energy: ProficiencyCriterionScore
  disruption: ProficiencyCriterionScore
  overall: number
  rubric_type: 'trainee' | 'graduate'
  rubric_version: string
}

// When the rubric couldn't be scored (short transcript / error), the backend
// stores a marker instead of scores.
export interface ProficiencyUnavailable {
  status: 'unavailable'
  reason?: string
}

export type ProficiencyResult = ProficiencyScores | ProficiencyUnavailable

// One scored session on the coach's trend (GET /analysis/proficiency-trend).
// Rungs and scores only — the justification text stays on the session view.
export interface ProficiencyTrendPoint {
  session_id: string
  started_at: string
  client_id: string | null // null for group sessions
  participant_client_ids: string[] // empty for 1:1
  is_group_session: boolean
  overall: number
  rubric_type: 'trainee' | 'graduate'
  criteria: Record<
    ProficiencyCriterionKey,
    Pick<ProficiencyCriterionScore, 'rung' | 'score'>
  >
}

export interface ProficiencyTrendResponse {
  points: ProficiencyTrendPoint[] // oldest first
  clients: { id: string; name: string }[] // every client the points reference
}

export interface CoachingAnalysis {
  session_id: string
  timestamp: string
  // Null when scoring failed or the transcript was too short; see coaching_failed.
  coaching_scores: CoachingScores | null
  go_live_scores: GOLIVEScores | null
  coaching_failed?: CoachingFailure | null
  sentiment: {
    overall: string
    score: number
    emotions: string[]
    engagement: string
  }
  suggestions: string[]
  personal_ai_suggestions?: string[]
  score_justifications?: Record<string, string>
  overall_assessment?: string
  key_strengths?: string[]
  areas_for_growth?: string[]
  breakthrough_moments?: string[]
  analysis_version: string
  processing_time_ms: number
}

// Why a session has no Meta-Performance scores (the scores are then null).
// 'error' / 'parse_error' are retried by the backend; 'conversation_too_short' is final.
export type CoachingFailure = 'error' | 'parse_error' | 'conversation_too_short'

export interface FullAnalysisResponse {
  session_id: string
  timestamp: string
  insights: SessionInsights | null
  coaching: {
    coaching_scores: CoachingScores | null
    go_live_scores: GOLIVEScores | null
    coaching_failed?: CoachingFailure | null
    sentiment: {
      overall: string
      score: number
      emotions: string[]
      engagement: string
    }
    suggestions: string[]
    score_justifications?: Record<string, string>
    overall_assessment?: string
    key_strengths?: string[]
    areas_for_growth?: string[]
    breakthrough_moments?: string[]
    analysis_version: string
    processing_time_ms: number
  } | null
  total_processing_time_ms?: number
  // Proficiency Ladder rubric, the primary score when the `proficiency-rubric`
  // flag is on. Null when never scored.
  proficiency?: ProficiencyResult | null
}

export class AnalysisService {
  // ===== NEW UNIFIED ENDPOINTS =====

  /**
   * Trigger complete analysis (insights + coaching metrics) in one call
   */
  static async triggerAnalysis(
    sessionId: string,
    force: boolean = false,
  ): Promise<FullAnalysisResponse> {
    const response = await ApiClient.post(
      `${BACKEND_URL}/analysis/${sessionId}/analyze${
        force ? '?force=true' : ''
      }`,
      {},
      300000, // 5 minute timeout for analysis
    )
    return response
  }

  /**
   * Get the latest analysis (both insights and coaching) in one call
   */
  static async getAnalysis(
    sessionId: string,
    // `quiet` for background polling: a failed read must not raise a toast
    // every few seconds.
    options?: { quiet?: boolean },
  ): Promise<FullAnalysisResponse | null> {
    try {
      const response = await ApiClient.get(
        `${BACKEND_URL}/analysis/${sessionId}/analysis`,
        undefined,
        options,
      )
      return response
    } catch {
      return null
    }
  }

  /**
   * The signed-in coach's Proficiency Ladder scores over time
   */
  static getProficiencyTrend(): Promise<ProficiencyTrendResponse> {
    return ApiClient.get(`${BACKEND_URL}/analysis/proficiency-trend`)
  }
}

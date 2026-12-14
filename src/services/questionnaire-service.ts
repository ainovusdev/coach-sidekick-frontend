import { ApiClient } from '@/lib/api-client'
import type {
  ScheduleSessionRequest,
  ScheduledSession,
  QuestionnaireValidation,
  QuestionnaireResponseView,
  LatestQuestionnaireResponse,
  ThrillFormStatusView,
  CoachReflectionView,
  QuestionnaireTokenResponse,
  StartBotResponse,
  PreSessionPrep,
} from '@/types/questionnaire'

const BACKEND_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  'https://coach-sidekick-backend-production.up.railway.app/api/v1'

export class QuestionnaireService {
  // ---- Authenticated (coach) ----

  static async scheduleSession(
    data: ScheduleSessionRequest,
  ): Promise<ScheduledSession> {
    return ApiClient.post(`${BACKEND_URL}/questionnaire/schedule`, data)
  }

  static async getUpcomingSessions(
    clientId?: string,
  ): Promise<ScheduledSession[]> {
    const params = clientId ? `?client_id=${clientId}` : ''
    return ApiClient.get(`${BACKEND_URL}/questionnaire/upcoming${params}`)
  }

  static async rescheduleSession(
    sessionId: string,
    scheduledFor: string,
  ): Promise<{ id: string; scheduled_for: string }> {
    return ApiClient.patch(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/reschedule`,
      { scheduled_for: scheduledFor },
    )
  }

  static async sendQuestionnaire(
    sessionId: string,
    clientId: string,
  ): Promise<QuestionnaireTokenResponse> {
    return ApiClient.post(`${BACKEND_URL}/questionnaire/send`, {
      session_id: sessionId,
      client_id: clientId,
    })
  }

  static async sendThrillForm(
    sessionId: string,
    clientId: string,
  ): Promise<QuestionnaireTokenResponse> {
    return ApiClient.post(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/send-thrill-form`,
      { session_id: sessionId, client_id: clientId },
    )
  }

  static async getResponses(
    sessionId: string,
    clientId?: string,
    kind?: 'pre_session' | 'post_session',
  ): Promise<QuestionnaireResponseView[]> {
    const search = new URLSearchParams()
    if (clientId) search.set('client_id', clientId)
    if (kind) search.set('kind', kind)
    const qs = search.toString()
    return ApiClient.get(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/responses${qs ? `?${qs}` : ''}`,
    )
  }

  static async getLatestForClient(
    clientId: string,
    kind: 'pre_session' | 'post_session',
    options: {
      excludeSessionId?: string
      withinHours?: number
      completedOnly?: boolean
    } = {},
  ): Promise<LatestQuestionnaireResponse | null> {
    const search = new URLSearchParams({ kind })
    if (options.excludeSessionId)
      search.set('exclude_session_id', options.excludeSessionId)
    if (options.withinHours)
      search.set('within_hours', String(options.withinHours))
    if (options.completedOnly) search.set('completed_only', 'true')
    return ApiClient.get(
      `${BACKEND_URL}/questionnaire/clients/${clientId}/latest?${search}`,
    )
  }

  static async getThrillForm(
    sessionId: string,
    clientId?: string,
  ): Promise<ThrillFormStatusView> {
    const search = new URLSearchParams()
    if (clientId) search.set('client_id', clientId)
    const qs = search.toString()
    return ApiClient.get(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/thrill-form${qs ? `?${qs}` : ''}`,
    )
  }

  static async getCoachReflection(
    sessionId: string,
  ): Promise<CoachReflectionView> {
    return ApiClient.get(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/coach-reflection`,
    )
  }

  static async sendCoachReflection(
    sessionId: string,
  ): Promise<CoachReflectionView> {
    return ApiClient.post(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/send-coach-reflection`,
      {},
    )
  }

  static async startBot(
    sessionId: string,
    meetingUrl: string,
    botName?: string,
  ): Promise<StartBotResponse> {
    return ApiClient.post(
      `${BACKEND_URL}/questionnaire/sessions/${sessionId}/start-bot`,
      { meeting_url: meetingUrl, bot_name: botName },
    )
  }

  // ---- Authenticated (client portal) ----

  static async getClientPreSession(): Promise<PreSessionPrep> {
    return ApiClient.get(`${BACKEND_URL}/client/pre-session-questionnaire`)
  }

  static async submitClientPreSession(
    sessionId: string,
    answers: { question_index: number; answer: string }[],
  ): Promise<{ status: string }> {
    return ApiClient.post(
      `${BACKEND_URL}/client/pre-session-questionnaire/submit`,
      { session_id: sessionId, answers },
    )
  }

  // ---- Public (no auth, raw fetch) ----

  static async validateToken(token: string): Promise<QuestionnaireValidation> {
    const res = await fetch(`${BACKEND_URL}/questionnaire/public/${token}`)
    if (!res.ok) {
      throw new Error('Questionnaire not found or expired')
    }
    return res.json()
  }

  static async submitAll(
    token: string,
    answers: { question_index: number; answer: string }[],
  ): Promise<void> {
    const res = await fetch(
      `${BACKEND_URL}/questionnaire/public/${token}/submit`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      },
    )
    if (!res.ok) {
      throw new Error('Failed to submit questionnaire')
    }
  }
}

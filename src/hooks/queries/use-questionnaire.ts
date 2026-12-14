import { useQuery } from '@tanstack/react-query'
import { QuestionnaireService } from '@/services/questionnaire-service'
import type {
  ScheduledSession,
  QuestionnaireResponseView,
  LatestQuestionnaireResponse,
  ThrillFormStatusView,
  CoachReflectionView,
  PreSessionPrep,
} from '@/types/questionnaire'

const questionnaireKeys = {
  upcoming: (clientId?: string) =>
    ['questionnaire', 'upcoming', clientId] as const,
  responses: (sessionId: string, clientId?: string) =>
    ['questionnaire', 'responses', sessionId, clientId] as const,
  thrillFormResponses: (sessionId: string, clientId?: string) =>
    ['questionnaire', 'thrill-form-responses', sessionId, clientId] as const,
  thrillForm: (sessionId: string, clientId?: string) =>
    ['questionnaire', 'thrill-form', sessionId, clientId] as const,
  coachReflection: (sessionId: string) =>
    ['questionnaire', 'coach-reflection', sessionId] as const,
  clientPreSession: () => ['questionnaire', 'client-pre-session'] as const,
  clientLatest: (
    clientId: string,
    kind: string,
    options: LatestForClientOptions,
  ) => ['questionnaire', 'client-latest', clientId, kind, options] as const,
}

interface LatestForClientOptions {
  /** Leave this session's own response out (the one in progress). */
  excludeSessionId?: string
  /** Only answers touched this recently. */
  withinHours?: number
  completedOnly?: boolean
  enabled?: boolean
}

export function useUpcomingSessions(clientId?: string) {
  return useQuery<ScheduledSession[]>({
    queryKey: questionnaireKeys.upcoming(clientId),
    queryFn: () => QuestionnaireService.getUpcomingSessions(clientId),
    staleTime: 30 * 1000, // 30 seconds
  })
}

export function useQuestionnaireResponses(
  sessionId: string | undefined,
  clientId?: string,
) {
  return useQuery<QuestionnaireResponseView[]>({
    queryKey: questionnaireKeys.responses(sessionId || '', clientId),
    queryFn: () =>
      QuestionnaireService.getResponses(sessionId!, clientId, 'pre_session'),
    enabled: !!sessionId,
    staleTime: 60 * 1000, // 1 minute
  })
}

// A client's most recent response of one kind, across sessions: the last
// Thrill Form they completed, or the pre-session answers they gave for another
// row when this session has none of its own.
export function useLatestClientQuestionnaire(
  clientId: string | undefined,
  kind: 'pre_session' | 'post_session',
  { enabled = true, ...options }: LatestForClientOptions = {},
) {
  return useQuery<LatestQuestionnaireResponse | null>({
    queryKey: questionnaireKeys.clientLatest(clientId || '', kind, options),
    queryFn: () =>
      QuestionnaireService.getLatestForClient(clientId!, kind, options),
    enabled: !!clientId && enabled,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/** How far back another session's pre-session answers still count as today's. */
const RECENT_ANSWERS_HOURS = 24

/**
 * The pre-session answers to show on a live session: its own, or (when the
 * call was started from a pasted link, so this row has none) the ones the
 * client gave for another session row in the last day.
 */
export function useLivePrepAnswers(
  sessionId: string | undefined,
  clientId: string | undefined,
) {
  const own = useQuestionnaireResponses(
    clientId ? sessionId : undefined,
    clientId,
  )
  const ownResponse = own.data?.[0] ?? null
  const needsFallback =
    !!sessionId && !!clientId && own.isSuccess && !ownResponse
  const recent = useLatestClientQuestionnaire(clientId, 'pre_session', {
    excludeSessionId: sessionId,
    withinHours: RECENT_ANSWERS_HOURS,
    enabled: needsFallback,
  })

  const response: QuestionnaireResponseView | null =
    ownResponse ?? (needsFallback ? (recent.data ?? null) : null)
  return {
    response,
    /** Set when the answers were given for a different session row. */
    fromOtherSession: !ownResponse && response ? recent.data : null,
    hasAnswers: !!response && response.responses.some(qa => qa.answer?.trim()),
    isLoading: own.isLoading || (needsFallback && recent.isLoading),
  }
}

// Thrill Form status — includes the "sent but not yet completed" state that the
// raw responses list can't express (no response row exists until the client
// opens the form).
export function useThrillForm(
  sessionId: string | undefined,
  clientId?: string,
) {
  return useQuery<ThrillFormStatusView>({
    queryKey: questionnaireKeys.thrillForm(sessionId || '', clientId),
    queryFn: () => QuestionnaireService.getThrillForm(sessionId!, clientId),
    enabled: !!sessionId,
    staleTime: 60 * 1000,
  })
}

// The coach's reflection on a sandbox session. `enabled` lets the caller keep
// the request from being made at all while the sandboxes flag is off.
export function useCoachReflection(
  sessionId: string | undefined,
  enabled = true,
) {
  return useQuery<CoachReflectionView>({
    queryKey: questionnaireKeys.coachReflection(sessionId || ''),
    queryFn: () => QuestionnaireService.getCoachReflection(sessionId!),
    enabled: !!sessionId && enabled,
    staleTime: 60 * 1000,
    // The coach fills it in another tab; pick the result up on return.
    refetchOnWindowFocus: true,
  })
}

// Pre-session prep questions for the logged-in client's next session — powers
// the on-demand prep form on the client portal dashboard.
export function useClientPreSession() {
  return useQuery<PreSessionPrep>({
    queryKey: questionnaireKeys.clientPreSession(),
    queryFn: () => QuestionnaireService.getClientPreSession(),
    staleTime: 5 * 60 * 1000,
  })
}

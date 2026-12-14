'use client'

import { CheckCircle2, ClipboardList, Clock, Loader2, Send } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSendQuestionnaire } from '@/hooks/mutations/use-questionnaire-mutations'
import { useLivePrepAnswers } from '@/hooks/queries/use-questionnaire'
import { formatDate, formatRelativeTime } from '@/lib/date-utils'
import { PrepColumn, PrepEmpty, PrepSkeleton } from './prep-column'
import { QuestionnaireAnswers } from './questionnaire-answers'

interface PreSessionAnswersSectionProps {
  sessionId: string
  clientId: string
  clientFirstName: string
  /** Offer to send the questionnaire when there are no answers (1:1 only). */
  canSend: boolean
}

/** What the client said they want from this session, in their own words. */
export function PreSessionAnswersSection({
  sessionId,
  clientId,
  clientFirstName,
  canSend,
}: PreSessionAnswersSectionProps) {
  const { response, fromOtherSession, isLoading } = useLivePrepAnswers(
    sessionId,
    clientId,
  )
  const sendQuestionnaire = useSendQuestionnaire()

  const meta = !response ? null : response.status === 'completed' ? (
    <Badge
      variant="secondary"
      className="border-forest bg-forest-bg text-xs text-forest"
    >
      <CheckCircle2 className="mr-1 h-3 w-3" />
      Completed
      {response.completed_at &&
        ` ${formatDate(response.completed_at, 'MMM d')}`}
    </Badge>
  ) : (
    <Badge
      variant="secondary"
      className="border-amber-token bg-amber-token-bg text-xs text-amber-token"
    >
      <Clock className="mr-1 h-3 w-3" />
      In progress
    </Badge>
  )

  return (
    <PrepColumn
      testId="prep-answers"
      icon={<ClipboardList className="h-4 w-4" />}
      title="Pre-session answers"
      meta={meta}
    >
      {isLoading ? (
        <PrepSkeleton />
      ) : response ? (
        <>
          {fromOtherSession && (
            <p
              data-testid="prep-answers-other-session"
              className="mb-4 rounded-lg border border-amber-token bg-amber-token-bg px-3 py-2 text-xs leading-relaxed text-amber-token"
            >
              Answered{' '}
              {formatRelativeTime(
                fromOtherSession.completed_at ?? fromOtherSession.session_date,
              )}{' '}
              for another session
              {fromOtherSession.session_date &&
                ` (${formatDate(fromOtherSession.session_date, 'MMM d, p')})`}
              . This one has no answers of its own.
            </p>
          )}
          <QuestionnaireAnswers answers={response.responses} />
        </>
      ) : (
        <PrepEmpty
          icon={<ClipboardList className="h-5 w-5" />}
          action={
            canSend && (
              <Button
                variant="outline"
                size="sm"
                disabled={sendQuestionnaire.isPending}
                onClick={() =>
                  sendQuestionnaire.mutate({ sessionId, clientId })
                }
              >
                {sendQuestionnaire.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                )}
                Send questionnaire
              </Button>
            )
          }
        >
          {clientFirstName} hasn&rsquo;t answered the pre-session questions for
          this session.
        </PrepEmpty>
      )}
    </PrepColumn>
  )
}

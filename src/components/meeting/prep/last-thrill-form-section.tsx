'use client'

import { ArrowUpRight, Sparkles } from 'lucide-react'
import { useLatestClientQuestionnaire } from '@/hooks/queries/use-questionnaire'
import { formatDate } from '@/lib/date-utils'
import { PrepColumn, PrepEmpty, PrepSkeleton } from './prep-column'
import { QuestionnaireAnswers } from './questionnaire-answers'

interface LastThrillFormSectionProps {
  /** The session in progress; its own form (not sent yet) is never "last". */
  sessionId: string
  clientId: string
  clientFirstName: string
}

/** How the client felt about the session before this one. */
export function LastThrillFormSection({
  sessionId,
  clientId,
  clientFirstName,
}: LastThrillFormSectionProps) {
  const { data, isLoading } = useLatestClientQuestionnaire(
    clientId,
    'post_session',
    { completedOnly: true, excludeSessionId: sessionId },
  )

  return (
    <PrepColumn
      testId="prep-thrill-form"
      icon={<Sparkles className="h-4 w-4" />}
      title="Last Thrill Form"
      meta={
        data && (
          <>
            {data.session_date && (
              <span className="text-xs text-ink-3">
                Session of {formatDate(data.session_date, 'MMM d')}
              </span>
            )}
            <a
              href={
                data.is_group_session
                  ? `/sessions/group/${data.session_id}`
                  : `/sessions/${data.session_id}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-ds-accent hover:underline"
            >
              Open
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </>
        )
      }
    >
      {isLoading ? (
        <PrepSkeleton />
      ) : data ? (
        <QuestionnaireAnswers answers={data.responses} />
      ) : (
        <PrepEmpty icon={<Sparkles className="h-5 w-5" />}>
          {clientFirstName} hasn&rsquo;t completed a Thrill Form yet.
        </PrepEmpty>
      )}
    </PrepColumn>
  )
}

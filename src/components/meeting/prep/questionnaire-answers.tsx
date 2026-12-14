import { cn } from '@/lib/utils'
import type { QuestionAnswerPair } from '@/types/questionnaire'

/**
 * A 1–10 rating or a yes/no: an answer that reads better as a chip beside
 * its question than as a paragraph under it.
 */
export function isShortAnswer(answer: string) {
  const trimmed = answer.trim()
  return (
    /^([1-9]|10)$/.test(trimmed) ||
    trimmed.toLowerCase() === 'yes' ||
    trimmed.toLowerCase() === 'no'
  )
}

export function formatAnswer(answer: string) {
  // Scale questions originate as a single 1–10 number string. Show "8 / 10"
  // so the rating is unmistakable in the coach view.
  const trimmed = answer.trim()
  if (/^([1-9]|10)$/.test(trimmed)) {
    return `${trimmed} / 10`
  }
  if (trimmed.toLowerCase() === 'yes' || trimmed.toLowerCase() === 'no') {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase()
  }
  return answer
}

/**
 * A client's answers, in the order they were asked: ratings and yes/no as a
 * chip beside the question, everything else in full underneath it.
 */
export function QuestionnaireAnswers({
  answers,
  className,
}: {
  answers: QuestionAnswerPair[]
  className?: string
}) {
  return (
    <dl className={cn('divide-y divide-line', className)}>
      {answers.map((qa, idx) => {
        const answer = qa.answer ?? ''
        const blank = !answer.trim()
        const chip = !blank && isShortAnswer(answer)
        return (
          <div
            key={qa.question_index ?? idx}
            className={cn(
              'py-3 first:pt-0 last:pb-0',
              chip && 'flex items-start justify-between gap-3',
            )}
          >
            <dt className="text-xs font-medium leading-snug text-ink-3">
              {qa.question_text}
            </dt>
            {chip ? (
              <dd className="shrink-0 rounded-md bg-surface-3 px-2 py-0.5 text-sm font-semibold text-ink">
                {formatAnswer(answer)}
              </dd>
            ) : (
              <dd
                className={cn(
                  'mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed',
                  blank ? 'text-ink-4' : 'text-ink',
                )}
              >
                {blank ? '—' : answer}
              </dd>
            )}
          </div>
        )
      })}
    </dl>
  )
}

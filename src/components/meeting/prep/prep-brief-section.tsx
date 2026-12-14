'use client'

import { useRef, useState } from 'react'
import { format } from 'date-fns'
import {
  AlertCircle,
  Check,
  Lightbulb,
  NotebookPen,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChatMarkdown } from '@/components/ui/chat-markdown'
import { useCreateNote } from '@/hooks/mutations/use-note-mutations'
import { useAgentInsight } from '@/hooks/queries/use-agent-insight'
import { cn } from '@/lib/utils'
import { PrepColumn, PrepSkeleton } from './prep-column'
import { useLivePrepPrompt } from './use-live-prep-prompt'

interface PrepBriefSectionProps {
  sessionId: string
  clientId: string
}

/**
 * The rendered prep as note HTML: the same structure the coach is reading,
 * with every attribute dropped (styling classes mean nothing in a note).
 */
function noteHtml(rendered: HTMLElement): string {
  const clone = rendered.cloneNode(true) as HTMLElement
  clone.querySelectorAll('*').forEach(el => {
    for (const attr of Array.from(el.attributes)) {
      if (!(el.tagName === 'A' && attr.name === 'href')) {
        el.removeAttribute(attr.name)
      }
    }
  })
  // ChatMarkdown wraps its output in one div; the note wants what is inside.
  const body = clone.firstElementChild ?? clone
  return `<p><strong>AI prep</strong></p>${body.innerHTML}`
}

/**
 * The AI prep for this client: how to open, what to follow up on, what to
 * watch for. Generation starts as the live page loads (`PrepWarmup`), so by
 * the time the coach looks it is usually here.
 */
export function PrepBriefSection({
  sessionId,
  clientId,
}: PrepBriefSectionProps) {
  const prompt = useLivePrepPrompt(clientId)
  const { data, isError, isFetching, regenerate } = useAgentInsight(
    prompt,
    'coach',
  )
  const createNote = useCreateNote(sessionId, clientId)
  const renderedRef = useRef<HTMLDivElement>(null)
  // The prep text that is already in the notes; a regenerated one can be added.
  const [addedMarkdown, setAddedMarkdown] = useState<string | null>(null)
  const added = !!data && addedMarkdown === data.markdown

  const addToNotes = () => {
    if (!data || !renderedRef.current) return
    const markdown = data.markdown
    createNote.mutate(
      {
        note_type: 'coach_private',
        title: `Session prep · ${format(new Date(), 'MMM d')}`,
        content: noteHtml(renderedRef.current),
        // The note list is per client; QuickNote sends it the same way.
        ...{ client_id: clientId },
      },
      { onSuccess: () => setAddedMarkdown(markdown) },
    )
  }

  return (
    <PrepColumn
      testId="prep-brief"
      icon={<Lightbulb className="h-4 w-4" />}
      title="Prep"
      meta={
        <>
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-ink-3">
            ✦ AI
          </span>
          <button
            type="button"
            onClick={() => regenerate()}
            disabled={!prompt || isFetching}
            aria-label="Regenerate prep"
            title="Regenerate"
            className="rounded-md p-1.5 text-ink-3 transition hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw
              className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')}
            />
          </button>
        </>
      }
      footer={
        data &&
        !isError && (
          <>
            <p className="min-w-0 flex-1 truncate text-[11px] text-ink-3">
              Generated from your data{isFetching ? ' · refreshing…' : ''}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-8 flex-shrink-0 gap-1.5 text-xs"
              disabled={added || createNote.isPending}
              onClick={addToNotes}
              data-testid="prep-add-to-notes"
            >
              {added ? (
                <>
                  <Check className="h-3.5 w-3.5 text-forest" />
                  Added to notes
                </>
              ) : (
                <>
                  <NotebookPen className="h-3.5 w-3.5" />
                  Add to notes
                </>
              )}
            </Button>
          </>
        )
      }
    >
      {isError ? (
        <div className="flex items-start gap-2 text-sm text-ink-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-token" />
          <div>
            <p>Couldn&rsquo;t prepare this right now.</p>
            <button
              type="button"
              onClick={() => regenerate()}
              className="mt-1 font-medium text-ds-accent hover:underline"
            >
              Try again
            </button>
          </div>
        </div>
      ) : data ? (
        <div ref={renderedRef} className="text-ink">
          <ChatMarkdown content={data.markdown} />
        </div>
      ) : (
        <>
          <PrepSkeleton />
          <p className="mt-4 text-xs text-ink-4">
            Preparing… usually under 30 seconds.
          </p>
        </>
      )}
    </PrepColumn>
  )
}

/**
 * Starts the prep generating as soon as the live page knows its client, so it
 * is ready before the coach asks. Renders nothing.
 */
export function PrepWarmup({ clientId }: { clientId: string }) {
  useAgentInsight(useLivePrepPrompt(clientId), 'coach')
  return null
}

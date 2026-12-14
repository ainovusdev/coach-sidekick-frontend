'use client'

/**
 * LivePrepOverlay: what the coach wants in front of them as a session starts,
 * side by side in one window: the client's pre-session answers, the AI prep,
 * and their last Thrill Form.
 */

import { ClipboardList } from 'lucide-react'
import { LastThrillFormSection } from '@/components/meeting/prep/last-thrill-form-section'
import { PreSessionAnswersSection } from '@/components/meeting/prep/pre-session-answers-section'
import { PrepBriefSection } from '@/components/meeting/prep/prep-brief-section'
import { useClient } from '@/hooks/queries/use-clients'
import { MeetingOverlay, type MeetingOverlayChrome } from './meeting-overlay'

interface LivePrepOverlayProps extends MeetingOverlayChrome {
  sessionId?: string
  clientId?: string
  clientName?: string | null
  isGroupSession?: boolean
}

export function LivePrepOverlay({
  sessionId,
  clientId,
  clientName: clientNameProp,
  isGroupSession,
  ...chrome
}: LivePrepOverlayProps) {
  const { data: clientRecord } = useClient(clientId)
  const clientName = clientNameProp || clientRecord?.name || null
  const firstName = clientName?.split(' ')[0] || 'Your client'

  return (
    <MeetingOverlay
      {...chrome}
      testId="live-prep-overlay"
      size="dialog"
      icon={<ClipboardList className="h-4 w-4" />}
      title={clientName ? `Prep for ${clientName}` : 'Session prep'}
      closeNoun="prep"
    >
      {sessionId && clientId ? (
        // Keyed by client: a group session swaps the whole window per person.
        <div
          key={clientId}
          className="grid h-full grid-cols-1 gap-px overflow-y-auto bg-line lg:grid-cols-3 lg:overflow-hidden"
        >
          <PreSessionAnswersSection
            sessionId={sessionId}
            clientId={clientId}
            clientFirstName={firstName}
            canSend={!isGroupSession}
          />
          <PrepBriefSection sessionId={sessionId} clientId={clientId} />
          <LastThrillFormSection
            sessionId={sessionId}
            clientId={clientId}
            clientFirstName={firstName}
          />
        </div>
      ) : (
        <div className="flex h-full items-center justify-center bg-surface-1 text-sm text-ink-3">
          No client is linked to this session yet.
        </div>
      )}
    </MeetingOverlay>
  )
}

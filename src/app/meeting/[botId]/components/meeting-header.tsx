'use client'

import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { BotStatus } from '@/components/meeting/bot-status'
import { WebSocketStatus } from '@/components/meeting/websocket-status'
import { ClientMeetingLink } from '@/components/meeting/client-meeting-link'
import { Bot } from '@/types/meeting'
import {
  ArrowLeft,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Moon,
  Sun,
} from 'lucide-react'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { GroupSessionBadge } from '@/components/group-session/group-session-badge'
import { CallTypeChip } from '@/components/sessions/call-type-select'

interface MeetingHeaderProps {
  bot: Bot | null
  isStoppingBot: boolean
  sessionId?: string | null
  clientId?: string | null
  clientName?: string | null
  isGroupSession?: boolean
  callType?: string | null
  onStopBot: () => void
  onNavigateBack: () => void
  /** Bring up the client's board. Omitted when the session has no client. */
  onOpenBoard?: () => void
  /** Bring up the session prep. Omitted when the session has no client. */
  onOpenPrep?: () => void
  /** The client has answered the pre-session questions. */
  prepHasAnswers?: boolean
}

/**
 * A header button that brings an overlay up over the meeting screen.
 * `onOpen` is omitted when the session has no client to show anything for.
 */
function OverlayButton({
  label,
  icon,
  hint,
  testId,
  onOpen,
  dot,
  dotLabel,
}: {
  label: string
  icon: React.ReactNode
  hint: string
  testId: string
  onOpen?: () => void
  dot?: boolean
  dotLabel?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button swallows hover; the span keeps the tooltip. */}
        <span className="relative" tabIndex={onOpen ? undefined : 0}>
          <Button
            variant="outline"
            size="sm"
            // Keep focus where it is (the notes editor), so closing the
            // overlay returns the coach to it.
            onMouseDown={e => e.preventDefault()}
            onClick={onOpen}
            disabled={!onOpen}
            data-testid={testId}
          >
            {icon}
            {label}
          </Button>
          {dot && (
            <span
              data-testid={`${testId}-dot`}
              role="status"
              aria-label={dotLabel}
              className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-surface-1 bg-ds-accent"
            />
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {onOpen
          ? dot && dotLabel
            ? `${dotLabel} · ${hint}`
            : hint
          : 'No client is linked to this session'}
      </TooltipContent>
    </Tooltip>
  )
}

export default function MeetingHeader({
  bot,
  isStoppingBot,
  sessionId,
  clientId,
  clientName,
  isGroupSession,
  callType,
  onStopBot,
  onNavigateBack,
  onOpenBoard,
  onOpenPrep,
  prepHasAnswers,
}: MeetingHeaderProps) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [shortcuts, setShortcuts] = useState({ board: 'Alt+B', prep: 'Alt+P' })

  useEffect(() => {
    setMounted(true)
    if (/Mac|iPhone|iPad/.test(navigator.platform)) {
      setShortcuts({ board: '⌥B', prep: '⌥P' })
    }
  }, [])

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }

  return (
    <div className="bg-surface-1 border-b border-line shadow-sm">
      <div className="w-full px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={onNavigateBack}
              className="text-ink-3 hover:text-ink "
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Dashboard
            </Button>

            {bot && (
              <div className="flex items-center gap-3">
                <div className="h-8 w-px bg-line " />
                <Badge variant="outline" className="font-mono text-xs ">
                  {bot.id}
                </Badge>
                <BotStatus bot={bot} onStop={onStopBot} compact />
                <div className="h-8 w-px bg-line " />
                <WebSocketStatus />
                {isGroupSession && (
                  <>
                    <div className="h-8 w-px bg-line " />
                    <GroupSessionBadge />
                  </>
                )}
              </div>
            )}
          </div>

          {bot && (
            <div className="flex items-center gap-3">
              {/* Call type: set it before stopping; the Thrill form goes out
                  as the call ends, and only for coaching calls. */}
              {sessionId && (
                <CallTypeChip sessionId={sessionId} callType={callType} />
              )}

              {/* The client's board and the session prep, over this screen */}
              {sessionId && (
                <>
                  <div className="h-6 w-px bg-line " />
                  <OverlayButton
                    label="Prep"
                    icon={<ClipboardList className="h-4 w-4 mr-2" />}
                    hint={`Answers, prep and last Thrill Form · ${shortcuts.prep}`}
                    testId="open-live-prep"
                    onOpen={onOpenPrep}
                    dot={prepHasAnswers}
                    dotLabel="The client answered the pre-session questions"
                  />
                  <OverlayButton
                    label="Board"
                    icon={<LayoutDashboard className="h-4 w-4 mr-2" />}
                    hint={`Client board · ${shortcuts.board}`}
                    testId="open-live-board"
                    onOpen={onOpenBoard}
                  />
                </>
              )}

              {/* Client Meeting Link - inline with actions */}
              {sessionId && (
                <>
                  <div className="h-6 w-px bg-line " />
                  <ClientMeetingLink
                    sessionId={sessionId}
                    clientId={clientId ?? null}
                    clientName={clientName}
                  />
                </>
              )}

              <div className="h-6 w-px bg-line " />

              {/* Theme Toggle */}
              {mounted && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleTheme}
                  className="text-ink-3 hover:text-ink "
                  title={
                    theme === 'dark'
                      ? 'Switch to light mode'
                      : 'Switch to dark mode'
                  }
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </Button>
              )}

              {bot.meeting_url !== '#' && (
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={bot.meeting_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Join Meeting
                  </a>
                </Button>
              )}

              <Button
                variant="destructive"
                size="sm"
                onClick={onStopBot}
                disabled={bot.status === 'call_ended' || isStoppingBot}
              >
                {isStoppingBot ? 'Stopping...' : 'Stop Bot'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

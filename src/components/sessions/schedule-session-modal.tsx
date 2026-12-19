'use client'

import {
  SandboxClientBadge,
  SandboxAssignmentHint,
  useSandboxClientMarkers,
  type SandboxAssignmentChoice,
} from '@/components/sandboxes/session-attribution'
import React, { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  format,
  addDays,
  isToday,
  isTomorrow,
  startOfDay,
  isSameDay,
} from 'date-fns'
import { fromZonedTime } from 'date-fns-tz'
import { resolveTimeZone } from '@/lib/date-utils'
import { CalendarIcon, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { useClientsSimple } from '@/hooks/queries/use-clients'
import { useScheduleSession } from '@/hooks/mutations/use-questionnaire-mutations'
import {
  CallTypeHint,
  CallTypeSelect,
} from '@/components/sessions/call-type-select'
import { TimeZoneSelect } from '@/components/sessions/time-zone-select'
import {
  DEFAULT_CALL_TYPE,
  isCoachingCall,
  type CallType,
} from '@/config/call-types'

interface ScheduleSessionModalProps {
  isOpen: boolean
  onClose: () => void
  preselectedClientId?: string
  /** The sandbox group this was opened from, so the coach is not asked again. */
  initialSandbox?: SandboxAssignmentChoice | null
}

// Quick-pick date options
function getQuickDates() {
  const today = startOfDay(new Date())
  return [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: format(addDays(today, 2), 'EEE, MMM d'), date: addDays(today, 2) },
    { label: format(addDays(today, 3), 'EEE, MMM d'), date: addDays(today, 3) },
    {
      label: `Next ${format(addDays(today, 7), 'EEEE')}`,
      date: addDays(today, 7),
    },
  ]
}

function formatDateLabel(date: Date | undefined) {
  if (!date) return 'Pick a date'
  if (isToday(date)) return `Today, ${format(date, 'MMM d')}`
  if (isTomorrow(date)) return `Tomorrow, ${format(date, 'MMM d')}`
  return format(date, 'EEE, MMM d, yyyy')
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1)
const MINUTES = ['00', '15', '30', '45']

export function ScheduleSessionModal({
  isOpen,
  onClose,
  preselectedClientId,
  initialSandbox = null,
}: ScheduleSessionModalProps) {
  const router = useRouter()
  const { data: clientsData, isLoading: loadingClients } = useClientsSimple()
  const clients = clientsData?.clients || []
  const sandboxMarkers = useSandboxClientMarkers(clients.map(c => c.id))
  const scheduleSession = useScheduleSession()

  const [clientId, setClientId] = useState(preselectedClientId || '')
  const [sessionDate, setSessionDate] = useState<Date | undefined>(undefined)
  const [hour, setHour] = useState('10')
  const [minute, setMinute] = useState('00')
  const [period, setPeriod] = useState<'AM' | 'PM'>('AM')
  const [title, setTitle] = useState('')
  const [titleManuallySet, setTitleManuallySet] = useState(false)
  const [meetingUrl, setMeetingUrl] = useState('')
  const [sendQuestionnaire, setSendQuestionnaire] = useState(true)
  const [callType, setCallType] = useState<CallType>(DEFAULT_CALL_TYPE)
  const [calendarOpen, setCalendarOpen] = useState(false)
  // The zone the typed time is read in: the saved Sidekick zone unless the
  // person scheduling picks another. Re-read each time the dialog opens,
  // because the saved zone loads after this component first mounts.
  const [timeZone, setTimeZone] = useState(() => resolveTimeZone())
  React.useEffect(() => {
    if (isOpen) setTimeZone(resolveTimeZone())
  }, [isOpen])
  // Which sandbox agreement this session credits. Filled in for us when there
  // is only one; a choice the coach makes when the coachee is in several.
  const [sandbox, setSandbox] = useState<SandboxAssignmentChoice | null>(
    initialSandbox,
  )

  const quickDates = useMemo(() => getQuickDates(), [])

  // Auto-populate title when client or date changes (unless manually edited)
  const selectedClient = clients.find(c => c.id === clientId)
  React.useEffect(() => {
    if (titleManuallySet) return
    if (selectedClient && sessionDate) {
      setTitle(
        `${selectedClient.name} - ${format(sessionDate, 'MMMM d, yyyy')}`,
      )
    } else {
      setTitle('')
    }
  }, [clientId, sessionDate, selectedClient, titleManuallySet])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!clientId || !sessionDate) return

    // Convert 12h to 24h
    let h = parseInt(hour)
    if (period === 'AM' && h === 12) h = 0
    if (period === 'PM' && h !== 12) h += 12

    // Interpret the picked calendar day + time as wall-clock in the zone
    // shown under the time, then convert to the absolute UTC instant we send
    // to the API.
    const pad = (n: number) => String(n).padStart(2, '0')
    const tz = timeZone
    const wall = `${sessionDate.getFullYear()}-${pad(
      sessionDate.getMonth() + 1,
    )}-${pad(sessionDate.getDate())}T${pad(h)}:${minute}:00`
    const scheduledForIso = fromZonedTime(wall, tz).toISOString()

    const result = await scheduleSession.mutateAsync({
      client_id: clientId,
      scheduled_for: scheduledForIso,
      title: title || undefined,
      meeting_url: meetingUrl || undefined,
      send_questionnaire: sendQuestionnaire,
      call_type: callType,
      ...(sandbox
        ? {
            sandbox_id: sandbox.sandbox_id,
            sandbox_group_id: sandbox.group_id,
          }
        : {}),
    })

    onClose()
    router.push(`/sessions/${result.id}`)
  }

  const handleClose = () => {
    setClientId(preselectedClientId || '')
    setSessionDate(undefined)
    setHour('10')
    setMinute('00')
    setPeriod('AM')
    setTitle('')
    setTitleManuallySet(false)
    setMeetingUrl('')
    setSendQuestionnaire(true)
    setCallType(DEFAULT_CALL_TYPE)
    setSandbox(initialSandbox)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="text-xl">Schedule Session</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Schedule an upcoming session and send a pre-session questionnaire to
            your client
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 mt-4">
          {/* Client Selection */}
          {!preselectedClientId && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Client <span className="text-vermillion">*</span>
              </Label>
              {loadingClients ? (
                <div className="flex items-center justify-center p-3 border rounded-md">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
              ) : (
                <Select value={clientId} onValueChange={setClientId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a client" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map(client => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.name}
                        <SandboxClientBadge
                          contexts={sandboxMarkers[client.id]}
                        />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <SandboxAssignmentHint
            clientIds={[clientId]}
            onDate={sessionDate ? format(sessionDate, 'yyyy-MM-dd') : undefined}
            value={sandbox}
            onChange={setSandbox}
          />
          {/* Date Selection */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              Date <span className="text-vermillion">*</span>
            </Label>

            {/* Quick date pills */}
            <div className="flex flex-wrap gap-1.5">
              {quickDates.map(qd => (
                <button
                  key={qd.label}
                  type="button"
                  onClick={() => setSessionDate(qd.date)}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium rounded-full border transition-all',
                    sessionDate && isSameDay(sessionDate, qd.date)
                      ? 'bg-ink text-ink-on-dark border-line '
                      : 'bg-surface-1 text-ink-3 border-line hover:border-line-strong hover:text-ink ',
                  )}
                >
                  {qd.label}
                </button>
              ))}
            </div>

            {/* Calendar picker */}
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !sessionDate && 'text-muted-foreground',
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {formatDateLabel(sessionDate)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={sessionDate}
                  onSelect={date => {
                    setSessionDate(date)
                    setCalendarOpen(false)
                  }}
                  disabled={date => date < startOfDay(new Date())}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Time Selection */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Time</Label>
            <div className="flex items-center gap-2">
              {/* Hour */}
              <Select value={hour} onValueChange={setHour}>
                <SelectTrigger className="w-[80px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <ScrollArea className="h-[200px]">
                    {HOURS.map(h => (
                      <SelectItem key={h} value={String(h)}>
                        {String(h).padStart(2, '0')}
                      </SelectItem>
                    ))}
                  </ScrollArea>
                </SelectContent>
              </Select>

              <span className="text-lg font-medium text-muted-foreground">
                :
              </span>

              {/* Minute */}
              <Select value={minute} onValueChange={setMinute}>
                <SelectTrigger className="w-[80px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MINUTES.map(m => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* AM/PM toggle */}
              <div className="flex rounded-lg border border-input overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPeriod('AM')}
                  className={cn(
                    'px-3 py-2 text-sm font-medium transition-colors',
                    period === 'AM'
                      ? 'bg-ink text-ink-on-dark '
                      : 'bg-surface-1 text-ink-3 hover:text-ink ',
                  )}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => setPeriod('PM')}
                  className={cn(
                    'px-3 py-2 text-sm font-medium transition-colors',
                    period === 'PM'
                      ? 'bg-ink text-ink-on-dark '
                      : 'bg-surface-1 text-ink-3 hover:text-ink ',
                  )}
                >
                  PM
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Label
                htmlFor="schedule-time-zone"
                className="text-xs font-normal text-ink-3"
              >
                Time zone
              </Label>
              <TimeZoneSelect
                id="schedule-time-zone"
                value={timeZone}
                onChange={setTimeZone}
                at={sessionDate}
                className="h-8 w-auto max-w-full text-xs"
              />
            </div>
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              Title{' '}
              <span className="text-muted-foreground font-normal">
                (Optional)
              </span>
            </Label>
            <Input
              placeholder="e.g., Weekly Check-in"
              value={title}
              onChange={e => {
                setTitle(e.target.value)
                setTitleManuallySet(true)
              }}
            />
          </div>

          {/* Call type */}
          <div className="space-y-2">
            <Label htmlFor="schedule-call-type" className="text-sm font-medium">
              Call type
            </Label>
            <CallTypeSelect
              id="schedule-call-type"
              value={callType}
              onChange={setCallType}
            />
            <CallTypeHint value={callType} />
          </div>

          {/* Meeting URL */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              Meeting URL{' '}
              <span className="text-muted-foreground font-normal">
                (Optional)
              </span>
            </Label>
            <Input
              placeholder="https://zoom.us/j/..."
              value={meetingUrl}
              onChange={e => setMeetingUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              You can add this later before starting the session
            </p>
          </div>

          {/* Send Questionnaire (coaching calls only) */}
          {isCoachingCall(callType) && (
            <div className="flex items-center space-x-3 p-3 rounded-lg bg-muted/50">
              <Checkbox
                id="send-questionnaire"
                checked={sendQuestionnaire}
                onCheckedChange={checked =>
                  setSendQuestionnaire(checked as boolean)
                }
              />
              <div>
                <Label
                  htmlFor="send-questionnaire"
                  className="text-sm font-medium cursor-pointer"
                >
                  Send pre-session questionnaire
                </Label>
                <p className="text-xs text-muted-foreground">
                  Client will receive 5 reflection questions via email
                </p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={scheduleSession.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                scheduleSession.isPending ||
                !clientId ||
                !sessionDate ||
                loadingClients
              }
              className="bg-ink hover:bg-ink-2 text-ink-on-dark "
            >
              {scheduleSession.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Scheduling...
                </>
              ) : (
                <>
                  <CalendarIcon className="w-4 h-4 mr-2" />
                  Schedule Session
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

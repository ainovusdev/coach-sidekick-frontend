'use client'

import { useMemo } from 'react'

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { resolveTimeZone } from '@/lib/date-utils'
import {
  deviceTimeZone,
  timeZoneLabel,
  timeZoneOptions,
} from '@/lib/time-zones'

interface TimeZoneSelectProps {
  id?: string
  /** The zone the typed time is read in. */
  value: string
  onChange: (tz: string) => void
  /** The day being scheduled, so the abbreviation is right across DST. */
  at?: Date
  className?: string
}

/**
 * Says which zone a typed time is in, and lets the person scheduling change
 * it: a coach who has travelled, or an assistant booking for a coach
 * elsewhere. The saved Sidekick zone and the device's zone come first.
 * Choosing a zone here changes this one booking, not the saved zone.
 */
export function TimeZoneSelect({
  id,
  value,
  onChange,
  at,
  className,
}: TimeZoneSelectProps) {
  const saved = resolveTimeZone()
  const device = deviceTimeZone()
  const { pinned, rest } = useMemo(
    () => timeZoneOptions([saved, device, value]),
    [saved, device, value],
  )
  const note = (tz: string) =>
    tz === saved && tz === device
      ? ''
      : tz === saved
        ? ' · your Sidekick zone'
        : tz === device
          ? ' · this device'
          : ''

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        aria-label="Time zone"
        data-testid="time-zone-select"
        className={className}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectGroup>
          {pinned.map(tz => (
            <SelectItem key={tz} value={tz}>
              {timeZoneLabel(tz, at)}
              {note(tz)}
            </SelectItem>
          ))}
        </SelectGroup>
        {rest.length > 0 && (
          <SelectGroup>
            <SelectLabel>All time zones</SelectLabel>
            {rest.map(tz => (
              <SelectItem key={tz} value={tz}>
                {tz.replace(/_/g, ' ')}
              </SelectItem>
            ))}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  )
}

import { formatInTimeZone } from 'date-fns-tz'

/**
 * A zone as a person reads it: "America/Chicago (CST)". The abbreviation is
 * for `at` (default now), since it changes with daylight saving.
 */
export function timeZoneLabel(tz: string, at: Date = new Date()): string {
  const name = tz.replace(/_/g, ' ')
  try {
    const abbr = formatInTimeZone(at, tz, 'zzz')
    return abbr && abbr !== tz ? `${name} (${abbr})` : name
  } catch {
    return name
  }
}

/** The device's own zone, or null where the browser will not say. */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

/**
 * Zones to offer in a picker: `first` (in order, de-duplicated) and then
 * every zone the browser knows.
 */
export function timeZoneOptions(first: Array<string | null | undefined>) {
  const all: string[] =
    typeof Intl !== 'undefined' &&
    typeof (Intl as any).supportedValuesOf === 'function'
      ? ((Intl as any).supportedValuesOf('timeZone') as string[])
      : []
  const pinned = [...new Set(first.filter((z): z is string => !!z))]
  return { pinned, rest: all.filter(z => !pinned.includes(z)) }
}

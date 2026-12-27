/**
 * "No session in 30+ days": the one rule behind the dashboard's follow-up chip
 * and greeting, and the Clients page filter the chip opens. Kept in one place
 * so the number on the dashboard and the list it links to cannot drift apart.
 *
 * A client who has never had a session is not counted: there is no last
 * session to be overdue from, and new clients would swamp the list.
 */
export const NO_RECENT_SESSION_DAYS = 30

/** The `?filter=` value the dashboard links with. */
export const NO_RECENT_SESSION_PARAM = 'no-recent-session'

export const NO_RECENT_SESSION_HREF = `/clients?filter=${NO_RECENT_SESSION_PARAM}`

export function hasNoRecentSession(
  lastSessionDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastSessionDate) return false
  const last = new Date(lastSessionDate)
  if (Number.isNaN(last.getTime())) return false
  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - NO_RECENT_SESSION_DAYS)
  return last < cutoff
}

/** "3 clients with no session in 30+ days" */
export function noRecentSessionLabel(count: number): string {
  return `${count} client${count === 1 ? '' : 's'} with no session in ${NO_RECENT_SESSION_DAYS}+ days`
}

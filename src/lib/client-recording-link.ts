/**
 * The link that takes a client straight to the recording of one session.
 *
 * It is the portal's own session page with the Recording tab selected, never
 * a storage URL: those expire within hours, and the portal signs a fresh one
 * every time the page is read. The client has to be signed in to the portal;
 * a signed-out visitor is sent to sign in and brought back here.
 */
export const RECORDING_TAB = 'recording'

export function clientRecordingPath(sessionId: string): string {
  return `/client-portal/sessions/${sessionId}?tab=${RECORDING_TAB}`
}

/** Absolute form, for copying. Call in the browser only. */
export function clientRecordingUrl(sessionId: string): string {
  return `${window.location.origin}${clientRecordingPath(sessionId)}`
}

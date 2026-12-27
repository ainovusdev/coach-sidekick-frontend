import { toast } from 'sonner'

import type { ClientPortalLink } from '@/services/client-service'
import { formatDate } from '@/lib/date-utils'

/** What the copy action is called for this link. */
export function portalLinkLabel(link: ClientPortalLink | undefined) {
  if (link?.kind === 'signup') return 'Copy invitation link'
  if (link?.kind === 'sign_in') return 'Copy sign-in link'
  return null
}

/**
 * Copy a client's portal link so the coach can send it by text or chat when
 * the email did not arrive. Call it straight from the click handler.
 */
export async function copyPortalLink(
  link: ClientPortalLink | undefined,
  clientName: string,
) {
  if (!link?.url) return
  try {
    await navigator.clipboard.writeText(link.url)
  } catch {
    // Clipboard API is unavailable over plain http and in some embedded views.
    toast.error('Could not copy the link')
    return
  }
  if (link.kind === 'signup') {
    toast.success('Invitation link copied', {
      description: `It opens ${clientName}'s account setup, works once${
        link.expires_at
          ? ` and expires ${formatDate(link.expires_at, 'MMM d')}`
          : ''
      }. Send it only to them.`,
    })
  } else {
    toast.success('Sign-in link copied', {
      description: `${clientName} signs in there with their own email and password.`,
    })
  }
}

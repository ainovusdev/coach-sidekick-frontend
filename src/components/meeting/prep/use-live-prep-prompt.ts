import { useMemo } from 'react'
import { useClient } from '@/hooks/queries/use-clients'
import {
  insightDateISO,
  nextSessionPrepPrompt,
} from '@/lib/agent-insight-prompts'

/**
 * The prep prompt for a client on the live meeting screen.
 *
 * It is the client page's "Prep for next session" prompt, composed the same
 * way from the same client record, so both ask for one string: a prep the
 * coach generated before the call is the prep they see in it, at once.
 * `null` until the client has loaded.
 */
export function useLivePrepPrompt(clientId: string | undefined): string | null {
  const { data: client } = useClient(clientId)
  return useMemo(
    () =>
      client
        ? nextSessionPrepPrompt({
            clientName: client.name,
            clientId: client.id,
            dateISO: insightDateISO(),
          })
        : null,
    [client],
  )
}

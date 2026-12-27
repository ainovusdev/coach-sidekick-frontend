'use client'

import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import axios from '@/lib/axios-config'
import { useAuth } from '@/contexts/auth-context'
import {
  savedTimezoneKey,
  useSavedTimezoneQuery,
} from '@/hooks/use-user-timezone'
import { deviceTimeZone, timeZoneLabel } from '@/lib/time-zones'

const PROMPT_ID = 'timezone-changed'
// "Keep" (or closing the prompt) is remembered for this user and pair of
// zones for the life of the tab, so coming back to the window does not ask
// again.
const DECLINED_KEY = 'tz_prompt_declined'

/**
 * Keeps the saved time zone honest without changing it behind anyone's back.
 *
 * The saved zone decides how scheduling forms read a typed time and which
 * clock client emails are written in. It used to be overwritten with the
 * device's zone once per tab, silently, and after the zone had already been
 * read: a coach who travelled kept scheduling in the old zone ("Cannot
 * schedule in the past" for a time that was hours away), and an assistant
 * booking from another zone moved the coach's emails to their own.
 *
 * Now: a first visit saves the device zone (there is nothing to overwrite).
 * After that, whenever the device and the saved zone differ, on load and each
 * time the window comes back into view, the user is asked which one to use.
 */
export function TimezoneSync() {
  const queryClient = useQueryClient()
  const { isAuthenticated, userId } = useAuth()
  const { data: saved, isSuccess: loaded } = useSavedTimezoneQuery()
  const isSuccess = loaded && isAuthenticated
  // Bumped when the window comes back, to look at the device zone again.
  const [, setLooks] = useState(0)

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') setLooks(n => n + 1)
    }
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.removeEventListener('focus', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])

  const device = isSuccess ? deviceTimeZone() : null

  useEffect(() => {
    if (!isAuthenticated) {
      // Signed out: the question was for whoever just left.
      toast.dismiss(PROMPT_ID)
      return
    }
    if (!isSuccess || !device) return
    // A super admin viewing as someone else is on that person's account:
    // their zone is not ours to set or to ask about.
    if (
      sessionStorage.getItem('view_as_coach_id') ||
      sessionStorage.getItem('view_as_client_id')
    ) {
      return
    }

    const save = async (zone: string) => {
      await axios.put('/auth/me', { timezone: zone })
      queryClient.setQueryData(savedTimezoneKey(userId), zone)
    }

    if (!saved) {
      // First visit: nothing to overwrite. Failure is silent and retried on
      // the next look.
      save(device).catch(() => {})
      return
    }

    if (saved === device) {
      toast.dismiss(PROMPT_ID)
      return
    }

    const pair = `${userId}:${saved}>${device}`
    if (sessionStorage.getItem(DECLINED_KEY) === pair) return

    toast(`Your device is on ${timeZoneLabel(device)}`, {
      id: PROMPT_ID,
      duration: Infinity,
      // The two buttons sit under the text: beside it they squeezed the
      // message into a column a few words wide.
      classNames: {
        toast: 'flex-wrap gap-y-3',
        content: 'basis-full',
        actionButton: '!ml-0',
      },
      description: `Sidekick is set to ${timeZoneLabel(saved)}. Sessions you schedule and the times in emails and reminders use that zone.`,
      action: {
        label: 'Switch to device zone',
        onClick: () => {
          save(device)
            .then(() =>
              toast.success(`Time zone set to ${timeZoneLabel(device)}`),
            )
            .catch(() => toast.error('Could not update your time zone'))
        },
      },
      cancel: {
        label: 'Keep',
        onClick: () => sessionStorage.setItem(DECLINED_KEY, pair),
      },
      onDismiss: () => sessionStorage.setItem(DECLINED_KEY, pair),
    })
  }, [isAuthenticated, userId, isSuccess, saved, device, queryClient])

  return null
}

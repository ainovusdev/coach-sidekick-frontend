import {
  test,
  expect,
  request as playwrightRequest,
  type Page,
} from '@playwright/test'
import { API, USERS, apiToken, auth, hideDevtools, login } from './helpers'

/**
 * A bot that is not producing a transcript says so.
 *
 *   • live page: a banner while the bot sits in the waiting room, gone once it
 *     is admitted; another once it has recorded for three minutes with no
 *     transcript line (captions off), which can be dismissed for the call
 *   • session page: a finished bot session with no transcript explains itself
 *     (being transcribed from the recording, never recorded, no speech, could
 *     not be transcribed) and only offers the upload when that can help
 *
 * The bot's state comes from Recall and the verdict from the backend's
 * recovery job, so both are answered here; the sessions are real rows.
 */

const CLIENT = { email: 'e2e-livestatus-ines@ptg-e2e.com', name: 'Ines Okafor' }

const banner = (page: Page) => page.getByTestId('live-status-banner')
const notice = (page: Page) => page.getByTestId('bot-outcome-notice')
const notes = (page: Page) => page.locator('.ProseMirror').first()
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

test.describe('a bot with no transcript', () => {
  test.describe.configure({ mode: 'serial' })

  let page: Page
  const bots = { waiting: '', captions: '', healthy: '' }
  const sessions = { empty: '' }
  let emptyBot = ''
  /** What Recall says about each bot right now. */
  const botStatus = new Map<string, { status: string; updated_at: string }>()
  /** What the backend has written on the empty session. */
  let verdict: Record<string, unknown> = {}
  let endedAt = ago(60 * 60 * 1000)

  test.beforeAll(async ({ browser }) => {
    const request = await playwrightRequest.newContext()
    const token = await apiToken(request, USERS.marcus.email)
    const stamp = Date.now()
    const post = async (path: string, data: unknown) => {
      const resp = await request.post(`${API}${path}`, {
        headers: auth(token),
        data,
      })
      if (!resp.ok())
        throw new Error(`POST ${path} → ${resp.status()} ${await resp.text()}`)
      return resp.json()
    }

    const client = await post('/clients/', {
      ...CLIENT,
      auto_send_questionnaire: false,
      auto_send_thrill_form: false,
      session_reminders_enabled: false,
      weekly_commitment_email_enabled: false,
    })
    const session = (botId: string) =>
      post('/sessions/', {
        client_id: client.id,
        bot_id: botId,
        meeting_url: 'https://meet.example.com/e2e-live-status',
      })

    bots.waiting = `e2e-live-status-waiting-${stamp}`
    bots.captions = `e2e-live-status-captions-${stamp}`
    bots.healthy = `e2e-live-status-healthy-${stamp}`
    await session(bots.waiting)
    await session(bots.captions)
    await session(bots.healthy)
    emptyBot = `e2e-live-status-empty-${stamp}`
    sessions.empty = (await session(emptyBot)).id
    await request.dispose()

    page = await browser.newPage()
    await login(page, USERS.marcus.email)

    await page.route('**/bots/*/status', route => {
      const botId = route.request().url().split('/bots/')[1].split('/')[0]
      const known = botStatus.get(botId)
      return route.fulfill({
        json: {
          id: botId,
          status: known?.status ?? 'joining_call',
          meeting_status: 'not_started',
          duration_seconds: 0,
          updated_at: known?.updated_at ?? new Date().toISOString(),
          sub_code: null,
        },
      })
    })
    // The empty session as the backend leaves it once the call is over.
    await page.route(`**/sessions/${sessions.empty}/details`, async route => {
      const response = await route.fetch()
      const json = await response.json()
      json.session = {
        ...json.session,
        status: 'completed',
        ended_at: endedAt,
        session_metadata: {
          ...(json.session.session_metadata ?? {}),
          ...verdict,
        },
      }
      await route.fulfill({ response, json })
    })
  })

  test.afterAll(async () => {
    await page?.close()
  })

  async function openLive(botId: string) {
    await page.goto(`/meeting/${botId}`)
    await hideDevtools(page)
    await expect(notes(page)).toBeVisible()
  }

  async function openSession() {
    await page.goto(`/sessions/${sessions.empty}`)
    await hideDevtools(page)
  }

  test('says the bot is waiting to be let in, until it is', async () => {
    botStatus.set(bots.waiting, {
      status: 'in_waiting_room',
      updated_at: ago(20_000),
    })
    await openLive(bots.waiting)

    await expect(banner(page)).toHaveAttribute('data-kind', 'waiting_room')
    await expect(banner(page)).toContainText('waiting to be let in')
    await expect(page.getByText('Waiting to be admitted')).toBeVisible()

    // The host admits it: the next status read clears the banner.
    botStatus.set(bots.waiting, {
      status: 'in_call_recording',
      updated_at: new Date().toISOString(),
    })
    await expect(banner(page)).toBeHidden({ timeout: 25_000 })
    await expect(page.getByText('Recording', { exact: true })).toBeVisible()
  })

  test('says captions are off once a recording has gone three minutes without a line', async () => {
    botStatus.set(bots.captions, {
      status: 'in_call_recording',
      updated_at: ago(4 * 60 * 1000),
    })
    await openLive(bots.captions)

    await expect(banner(page)).toHaveAttribute('data-kind', 'no_captions')
    await expect(banner(page)).toContainText('No live transcript yet')
    await expect(banner(page)).toContainText('will be transcribed when it ends')
    await banner(page).getByText('Turn captions on in Zoom').click()
    await expect(banner(page)).toContainText('Automated captions')

    // Dismissed for this call, and it stays dismissed over a reload.
    await banner(page).getByRole('button', { name: 'Dismiss' }).click()
    await expect(banner(page)).toBeHidden()
    await openLive(bots.captions)
    await expect(banner(page)).toBeHidden()
  })

  test('stays quiet for a bot that has only just started recording', async () => {
    botStatus.set(bots.healthy, {
      status: 'in_call_recording',
      updated_at: ago(30_000),
    })
    await openLive(bots.healthy)
    await expect(page.getByText('Recording', { exact: true })).toBeVisible()
    await expect(banner(page)).toBeHidden()
  })

  test('a session being transcribed from its recording says so and asks for nothing', async () => {
    verdict = {
      transcript_recovery: {
        state: 'requested',
        bot_id: emptyBot,
        attempts: 1,
        requested_at: ago(60_000),
      },
    }
    await openSession()

    await expect(notice(page)).toHaveAttribute('data-kind', 'transcribing')
    await expect(notice(page)).toContainText('Transcribing from the recording')
    await expect(page.getByText(/upload/i)).toHaveCount(0)
  })

  test('a call that has only just ended is being checked', async () => {
    verdict = {}
    endedAt = ago(30_000)
    await openSession()
    await expect(notice(page)).toHaveAttribute('data-kind', 'checking')
    endedAt = ago(60 * 60 * 1000)
  })

  test('a bot that never got in is explained, with the upload still offered', async () => {
    verdict = {
      bot_outcome: {
        code: 'never_recorded',
        reason: 'waiting_room',
        bot_id: emptyBot,
      },
    }
    await openSession()

    await expect(notice(page)).toHaveAttribute('data-kind', 'never_recorded')
    await expect(notice(page)).toContainText('never got into this meeting')
    await expect(notice(page)).toContainText('left in the waiting room')
    await expect(notice(page)).toContainText('upload it below')
  })

  test('a recording that could not be transcribed says so', async () => {
    verdict = {
      transcript_recovery: { state: 'expired', bot_id: emptyBot, attempts: 0 },
    }
    await openSession()
    await expect(notice(page)).toHaveAttribute('data-kind', 'recovery_failed')
    await expect(notice(page)).toContainText("couldn't transcribe")

    verdict = {
      transcript_recovery: { state: 'empty', bot_id: emptyBot, attempts: 1 },
    }
    await openSession()
    await expect(notice(page)).toHaveAttribute('data-kind', 'no_speech')
  })

  test('what an earlier bot left on a reused row is not shown', async () => {
    verdict = {
      bot_outcome: {
        code: 'never_recorded',
        reason: 'waiting_room',
        bot_id: 'an-earlier-bot',
      },
    }
    await openSession()
    await expect(page.getByText(/upload/i).first()).toBeVisible()
    await expect(notice(page)).toHaveCount(0)
  })
})

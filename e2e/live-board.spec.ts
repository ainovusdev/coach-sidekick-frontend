import {
  test,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Page,
  type WebSocketRoute,
} from '@playwright/test'
import { API, USERS, apiToken, auth, hideDevtools, login } from './helpers'

/**
 * The client's board over the live meeting screen.
 *
 *   • the Board button and Alt+B bring it up; Alt+B again puts the coach back
 *     in the note they were writing, draft intact
 *   • Escape closes one layer at a time: a record drawer or a form first,
 *     the board last
 *   • an outcome edited on the board shows on the board
 *   • a commitment dragged to Done moves from Active to Past in the meeting's
 *     own commitments column as soon as the board closes
 *   • a change made elsewhere reaches the open board without a reload
 *   • suggestions that arrive behind the board are announced on it
 *   • a session that finishes while the board is open waits for it to close
 *     before the summary takes over
 *
 * Fixtures: Lena is a client row under Marcus, made here through the API (the
 * seed script's `reset` removes her). The bot id is invented: the page reads
 * "unknown" for a bot Recall has never heard of and carries on.
 */

const LENA = { email: 'e2e-liveboard-lena@ptg-e2e.com', name: 'Lena Brandt' }
const VISION = 'Live board: lead the region'
const OUTCOME = 'Live board: run the offsite'
const OUTCOME_EDITED = 'Live board: run the spring offsite'
const KEEP = 'Live board: draft the agenda'
const FINISH = 'Live board: book the venue'
const KEEP_RENAMED = 'Live board: draft the agenda v2'

async function api(
  request: APIRequestContext,
  token: string,
  method: 'get' | 'post' | 'patch',
  path: string,
  data?: unknown,
) {
  const resp = await request[method](`${API}${path}`, {
    headers: auth(token),
    data,
  })
  if (!resp.ok())
    throw new Error(
      `${method.toUpperCase()} ${path} → ${resp.status()} ${await resp.text()}`,
    )
  return resp.json()
}

const overlay = (page: Page) => page.getByTestId('live-board-overlay')
const notes = (page: Page) => page.locator('.ProseMirror').first()

async function expectBoard(page: Page, open: boolean) {
  await expect(overlay(page)).toHaveAttribute(
    'data-open',
    open ? 'true' : 'false',
  )
}

test.describe('live meeting — client board', () => {
  test.describe.configure({ mode: 'serial' })

  let page: Page
  let token: string
  let botId: string
  let keepId: string
  let sessionId: string
  /** The page's end of the backend socket, to speak as the server. */
  let socket: WebSocketRoute | undefined
  const serverSays = (type: string, data: unknown) =>
    socket!.send(JSON.stringify({ type, data }))

  test.beforeAll(async ({ browser }) => {
    const request = await playwrightRequest.newContext()
    token = await apiToken(request, USERS.marcus.email)

    const client = await api(request, token, 'post', '/clients/', {
      name: LENA.name,
      email: LENA.email,
      auto_send_questionnaire: false,
      auto_send_thrill_form: false,
      session_reminders_enabled: false,
      weekly_commitment_email_enabled: false,
    })
    const goal = await api(request, token, 'post', '/goals/', {
      client_id: client.id,
      title: VISION,
    })
    const outcome = await api(request, token, 'post', '/targets/', {
      client_id: client.id,
      title: OUTCOME,
      goal_ids: [goal.id],
      sprint_ids: [],
    })
    for (const title of [KEEP, FINISH]) {
      const commitment = await api(request, token, 'post', '/commitments/', {
        client_id: client.id,
        title,
        type: 'commitment',
        priority: 'medium',
        target_ids: [outcome.id],
      })
      if (title === KEEP) keepId = commitment.id
    }
    botId = `e2e-live-board-${Date.now()}`
    const session = await api(request, token, 'post', '/sessions/', {
      client_id: client.id,
      bot_id: botId,
      meeting_url: 'https://meet.example.com/e2e-live-board',
    })
    sessionId = session.id
    await request.dispose()

    page = await browser.newPage()
    // Pass the backend socket through untouched, keeping a handle on it.
    await page.routeWebSocket(
      url => !url.pathname.startsWith('/_next'),
      ws => {
        ws.connectToServer()
        socket = ws
      },
    )
    await login(page, USERS.marcus.email)
    await page.goto(`/meeting/${botId}`)
    await hideDevtools(page)
    await expect(notes(page)).toBeVisible()
  })

  test.afterAll(async () => {
    await page?.close()
  })

  test('Alt+B opens the board and hands the note back on close', async () => {
    await notes(page).click()
    await page.keyboard.type('First half')

    await page.keyboard.press('Alt+KeyB')
    await expectBoard(page, true)
    await expect(overlay(page)).toContainText(`${LENA.name}'s board`)
    await expect(overlay(page).getByText(VISION).first()).toBeVisible()
    await expect(overlay(page).getByText(KEEP)).toBeVisible()
    await expect(overlay(page).getByText(FINISH)).toBeVisible()

    await page.keyboard.press('Alt+KeyB')
    await expectBoard(page, false)
    await page.keyboard.type(' second half')
    await expect(notes(page)).toHaveText('First half second half')
  })

  test('Escape closes a record drawer first, then the board', async () => {
    await page.getByTestId('open-live-board').click()
    await expectBoard(page, true)

    await overlay(page).getByText(OUTCOME).first().click()
    const drawer = overlay(page).getByText('Meta Performance Outcome', {
      exact: true,
    })
    await expect(drawer).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expectBoard(page, true)

    await page.keyboard.press('Escape')
    await expectBoard(page, false)
  })

  test('an outcome is edited on the board; Escape in the form keeps the board', async () => {
    await page.getByTestId('open-live-board').click()
    await overlay(page).getByText(OUTCOME).first().click()
    await overlay(page).getByRole('button', { name: 'Edit' }).click()

    const form = page.getByRole('dialog').filter({ hasText: 'Save Changes' })
    await expect(form).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(form).toBeHidden()
    await expectBoard(page, true)

    await overlay(page).getByText(OUTCOME).first().click()
    await overlay(page).getByRole('button', { name: 'Edit' }).click()
    await form.locator('#title').fill(OUTCOME_EDITED)
    await form.getByRole('button', { name: 'Save Changes' }).click()
    await expect(form).toBeHidden()
    await expect(overlay(page).getByText(OUTCOME_EDITED).first()).toBeVisible()
  })

  test('a commitment dragged to Done moves to Past in the meeting column', async () => {
    await expectBoard(page, true)
    await overlay(page)
      .getByText(FINISH)
      .dragTo(overlay(page).getByText('Completed commitments will appear here'))
    await expect(page.getByText('Moved to Done')).toBeVisible()

    await page.getByRole('button', { name: 'Close the board' }).click()
    await expectBoard(page, false)

    // The board stays mounted (hidden) in the body, so look only at the
    // meeting screen itself.
    const screen = page.locator('div.h-screen').first()
    await screen.getByRole('button', { name: /^Active/ }).click()
    await expect(screen.getByText(KEEP)).toBeVisible()
    await expect(screen.getByText(FINISH)).toBeHidden()
    await screen.getByRole('button', { name: /^Past/ }).click()
    await expect(screen.getByText(FINISH)).toBeVisible()
  })

  test('a change made elsewhere reaches the open board', async () => {
    await page.getByTestId('open-live-board').click()
    await expect(overlay(page).getByText(KEEP)).toBeVisible()

    const request = await playwrightRequest.newContext()
    await api(request, token, 'patch', `/commitments/${keepId}`, {
      title: KEEP_RENAMED,
    })
    await request.dispose()

    await expect(overlay(page).getByText(KEEP_RENAMED)).toBeVisible({
      timeout: 45_000,
    })
  })

  test('suggestions arriving behind the board are announced on it', async () => {
    await expectBoard(page, true)
    const pill = overlay(page).getByRole('button', {
      name: 'New AI suggestions',
    })
    await expect(pill).toBeHidden()

    serverSays('suggestions_update', { suggestions: [], replace: false })
    await pill.click()
    await expectBoard(page, false)

    // Read: the next time the board opens, there is nothing to announce.
    await page.keyboard.press('Alt+KeyB')
    await expectBoard(page, true)
    await expect(pill).toBeHidden()
  })

  test('a finished session waits for the board to close', async () => {
    await expectBoard(page, true)
    serverSays('session:completed', {
      botId,
      sessionId,
      timestamp: new Date().toISOString(),
    })
    await expect(
      overlay(page).getByText('The summary opens when you close the board'),
    ).toBeVisible()

    // Longer than the redirect's own delay: the coach is still on the board.
    await page.waitForTimeout(2500)
    expect(new URL(page.url()).pathname).toBe(`/meeting/${botId}`)

    await overlay(page).getByRole('button', { name: 'Go to summary' }).click()
    await page.waitForURL(`**/sessions/${sessionId}`)
  })
})

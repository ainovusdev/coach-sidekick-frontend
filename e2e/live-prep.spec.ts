import {
  test,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Page,
} from '@playwright/test'
import { API, USERS, apiToken, auth, hideDevtools, login } from './helpers'

/**
 * Prep over the live meeting screen: the client's pre-session answers, the AI
 * prep and their last Thrill Form, side by side in one window.
 *
 *   • it opens by itself as the coach arrives when the client has answered,
 *     once: a reload leaves the notes alone and the button keeps its dot
 *   • Alt+P toggles it, Alt+B switches to the board and back, and closing
 *     hands the note back
 *   • the prep can be added to the session's notes
 *   • a session started from a pasted link shows the answers the client gave
 *     for the other row that day, labelled as such
 *   • a client with nothing on file gets three plain empty states and no popup
 *
 * Fixtures are made here through the API (the seed script's `reset` removes
 * them): forms are sent, then answered by token like a client would. The agent
 * has no model locally, so its one insight request is answered here.
 */

const NORA = { email: 'e2e-liveprep-nora@ptg-e2e.com', name: 'Nora Lindqvist' }
const OMARI = { email: 'e2e-liveprep-omari@ptg-e2e.com', name: 'Omari Shaw' }
const FOCUS = 'Live prep: I want to plan the board presentation'
const PREP_LINE = 'Live prep: ask how the dry run went'
const PREP_MARKDOWN = [
  `**Open with** — ${PREP_LINE}.`,
  '**Follow up on**',
  '- The slide deck she promised to finish',
  '**Watch for** — taking on the whole presentation alone.',
].join('\n\n')

async function api(
  request: APIRequestContext,
  token: string,
  method: 'get' | 'post',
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

/** Answer a form the way its recipient would: by the token in the link. */
async function answerForm(
  request: APIRequestContext,
  token: string,
  answer: (index: number) => string,
) {
  const form = await request.get(`${API}/questionnaire/public/${token}`)
  if (!form.ok()) throw new Error(`form ${token}: ${form.status()}`)
  const { questions } = await form.json()
  const resp = await request.post(
    `${API}/questionnaire/public/${token}/submit`,
    {
      data: {
        answers: questions.map((q: { index: number }) => ({
          question_index: q.index,
          answer: answer(q.index),
        })),
      },
    },
  )
  if (!resp.ok()) throw new Error(`submit ${token}: ${resp.status()}`)
}

const prep = (page: Page) => page.getByTestId('live-prep-overlay')
const board = (page: Page) => page.getByTestId('live-board-overlay')
const notes = (page: Page) => page.locator('.ProseMirror').first()
const dot = (page: Page) => page.getByTestId('open-live-prep-dot')

async function open(page: Page, botId: string) {
  await page.goto(`/meeting/${botId}`)
  await hideDevtools(page)
  await expect(notes(page)).toBeVisible()
}

test.describe('live meeting — prep', () => {
  test.describe.configure({ mode: 'serial' })

  let page: Page
  const bots = { answered: '', pastedLink: '', nothing: '' }

  test.beforeAll(async ({ browser }) => {
    const request = await playwrightRequest.newContext()
    const token = await apiToken(request, USERS.marcus.email)
    const stamp = Date.now()

    const client = (who: { name: string; email: string }) =>
      api(request, token, 'post', '/clients/', {
        ...who,
        auto_send_questionnaire: false,
        auto_send_thrill_form: false,
        session_reminders_enabled: false,
        weekly_commitment_email_enabled: false,
      })
    const session = (clientId: string, botId: string) =>
      api(request, token, 'post', '/sessions/', {
        client_id: clientId,
        bot_id: botId,
        meeting_url: 'https://meet.example.com/e2e-live-prep',
      })

    const nora = await client(NORA)
    const omari = await client(OMARI)

    // An earlier session of Nora's, with its Thrill Form completed.
    const earlier = await session(nora.id, `e2e-live-prep-earlier-${stamp}`)
    const thrill = await api(
      request,
      token,
      'post',
      `/questionnaire/sessions/${earlier.id}/send-thrill-form`,
      { session_id: earlier.id, client_id: nora.id },
    )
    await answerForm(request, thrill.token, () => '9')

    // The session she answered the pre-session questions for…
    bots.answered = `e2e-live-prep-answered-${stamp}`
    const answered = await session(nora.id, bots.answered)
    const pre = await api(request, token, 'post', '/questionnaire/send', {
      session_id: answered.id,
      client_id: nora.id,
    })
    await answerForm(request, pre.token, index =>
      index === 0 ? FOCUS : `Answer ${index}`,
    )

    // …and a second row for the same call, started from a pasted link.
    bots.pastedLink = `e2e-live-prep-pasted-${stamp}`
    await session(nora.id, bots.pastedLink)

    bots.nothing = `e2e-live-prep-nothing-${stamp}`
    await session(omari.id, bots.nothing)
    await request.dispose()

    page = await browser.newPage()
    await login(page, USERS.marcus.email)
    // After login, whose own agent rule aborts: the newest route answers first.
    await page.route('**/coach/agent/insight', route =>
      route.fulfill({
        json: {
          markdown: PREP_MARKDOWN,
          model: 'e2e',
          cached: false,
          generated_at: new Date().toISOString(),
        },
      }),
    )
  })

  test.afterAll(async () => {
    await page?.close()
  })

  test('opens on arrival with the answers, the prep and the last Thrill Form', async () => {
    await open(page, bots.answered)

    await expect(prep(page)).toHaveAttribute('data-open', 'true')
    await expect(prep(page)).toContainText(`Prep for ${NORA.name}`)
    await expect(dot(page)).toBeVisible()

    const answers = prep(page).getByTestId('prep-answers')
    await expect(answers.getByText(FOCUS)).toBeVisible()
    await expect(answers.getByText('Completed')).toBeVisible()
    await expect(
      prep(page).getByTestId('prep-answers-other-session'),
    ).toHaveCount(0)

    await expect(
      prep(page).getByTestId('prep-brief').getByText(PREP_LINE),
    ).toBeVisible()

    const thrill = prep(page).getByTestId('prep-thrill-form')
    await expect(thrill.getByText('9 / 10').first()).toBeVisible()
    await expect(thrill.getByRole('link', { name: 'Open' })).toHaveAttribute(
      'target',
      '_blank',
    )

    await page.keyboard.press('Escape')
    await expect(prep(page)).toHaveAttribute('data-open', 'false')
    // The answers used to hide in a sidebar tab; there is one place now.
    await expect(page.getByRole('button', { name: 'Q&A' })).toHaveCount(0)
  })

  test('a reload leaves the notes alone and keeps the dot', async () => {
    await page.reload()
    await hideDevtools(page)
    await expect(notes(page)).toBeVisible()
    await expect(dot(page)).toBeVisible()
    // Never opened on this load, so it was never mounted.
    await expect(prep(page)).toHaveCount(0)
  })

  test('Alt+P toggles, Alt+B switches, and the note comes back', async () => {
    await notes(page).click()
    await page.keyboard.type('First half')

    await page.keyboard.press('Alt+KeyP')
    await expect(prep(page)).toHaveAttribute('data-open', 'true')

    await page.keyboard.press('Alt+KeyB')
    await expect(board(page)).toHaveAttribute('data-open', 'true')
    await expect(prep(page)).toHaveAttribute('data-open', 'false')

    await page.keyboard.press('Alt+KeyP')
    await expect(prep(page)).toHaveAttribute('data-open', 'true')
    await expect(board(page)).toHaveAttribute('data-open', 'false')

    await page.keyboard.press('Alt+KeyP')
    await expect(prep(page)).toHaveAttribute('data-open', 'false')
    await page.keyboard.type(' second half')
    await expect(notes(page)).toHaveText('First half second half')
  })

  test('the prep is added to the session notes', async () => {
    await page.getByTestId('open-live-prep').click()
    const add = prep(page).getByTestId('prep-add-to-notes')
    await add.click()
    await expect(add).toHaveText('Added to notes')
    await expect(add).toBeDisabled()

    await page.getByRole('button', { name: 'Close prep' }).click()
    await expect(prep(page)).toHaveAttribute('data-open', 'false')
    const screen = page.locator('div.h-screen').first()
    await expect(screen.getByText(PREP_LINE, { exact: false })).toBeVisible()
  })

  test('a pasted-link session shows the answers given for the other row', async () => {
    await open(page, bots.pastedLink)

    await expect(prep(page)).toHaveAttribute('data-open', 'true')
    const answers = prep(page).getByTestId('prep-answers')
    await expect(
      answers.getByTestId('prep-answers-other-session'),
    ).toContainText('for another session')
    await expect(answers.getByText(FOCUS)).toBeVisible()
  })

  test('a client with nothing on file gets empty states and no popup', async () => {
    await open(page, bots.nothing)
    // Long enough for the answers request to have come back empty.
    await expect(page.getByTestId('open-live-prep')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(prep(page)).toHaveCount(0)
    await expect(dot(page)).toHaveCount(0)

    await page.getByTestId('open-live-prep').click()
    await expect(prep(page)).toHaveAttribute('data-open', 'true')
    await expect(prep(page).getByTestId('prep-answers')).toContainText(
      'hasn’t answered the pre-session questions',
    )
    await expect(
      prep(page).getByRole('button', { name: 'Send questionnaire' }),
    ).toBeVisible()
    await expect(prep(page).getByTestId('prep-thrill-form')).toContainText(
      'hasn’t completed a Thrill Form yet',
    )
  })
})

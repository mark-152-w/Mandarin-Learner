// Offline audit against the production build: `npm run build && npm run e2e:offline`.
// Loads the app online once (until the service worker has the whole precache), switches the network off, and then
// uses the app: whole lessons, a literary story, idioms, Shanghainese, word pages, search, and a reload.
// Page errors, console errors and failed requests all fail the run, except the few listed in EXPECTED_FAILURES
// (things that are runtime-cached or optional and are handled in the UI).
import { createRequire } from 'node:module'
import { cp, mkdtemp, readFile, rm as removeDir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answerOne, assert, playSession, rows, startServer } from './lib.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')

const PORT = 4180
const BASE = `http://localhost:${PORT}/Mandarin-Learner/`

/** Requests that may fail offline because the app copes with their absence (and says so). */
const EXPECTED_FAILURES = [
  // stroke data beyond HSK 1–4 comes from the runtime cache; Settings → "Download for offline" fills it
  /\/strokes\/ext\/.*\.json$/,
]
const expected = (url) => EXPECTED_FAILURES.some((re) => re.test(url))

// serve a copy of dist/: a rebuild by someone else mid-run would otherwise look like an app update to the worker
const copy = await mkdtemp(join(tmpdir(), 'longmen-offline-'))
await cp('dist', copy, { recursive: true })

// how many files the service worker precaches (the manifest inside sw.js)
const sw = await readFile(join(copy, 'sw.js'), 'utf8')
const PRECACHE_COUNT = (sw.match(/\{url:"/g) ?? sw.match(/"url":/g) ?? []).length
assert(PRECACHE_COUNT > 100, `could not read the precache manifest from dist/sw.js (${PRECACHE_COUNT})`)

const checks = []
const check = (name, fn, online = false) => checks.push([name, fn, online])

/** The online phase: the service worker takes control and fills the precache. */
async function warmUp(page) {
  await page.goto(BASE)
  await page.waitForSelector("text=Today's plan")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(
    async (n) => {
      const names = (await caches.keys()).filter((k) => k.includes('precache'))
      let count = 0
      for (const k of names) count += (await (await caches.open(k)).keys()).length
      return count >= n
    },
    PRECACHE_COUNT,
    { timeout: 180000, polling: 1000 },
  )
  // a reload hands the page to the worker (the first load is uncontrolled)
  await page.reload()
  await page.waitForSelector("text=Today's plan")
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
}

check('a full HSK 1 lesson: guess, word cards with a stroke animation, the article, practice, the deck, a review card', async (page) => {
  await page.goto(BASE + '#/lesson/l1-02-1/read')
  await page.click('button:has-text("Guess first")')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  for (let i = 0; i < 12 && (await page.$('button[aria-label="End session"]')); i++) await answerOne(page)
  if (await page.$('button:has-text("Learn the words")')) await page.click('button:has-text("Learn the words")')
  await page.waitForSelector('section[aria-label="New words"]', { timeout: 15000 })
  assert((await page.$$('section[aria-label="New words"] a[href*="word/"]')).length >= 5, 'word cards')
  await page.waitForSelector('main article, main section h2', { timeout: 5000 })
  // a core character's stroke animation (the word page shows it)
  await page.goto(BASE + '#/word/' + encodeURIComponent('你'))
  await page.waitForSelector('button[aria-label^="Stroke order of 你"] svg', { timeout: 10000 })
  await page.goto(BASE + '#/lesson/l1-02-1/read')
  await page.waitForSelector('section[aria-label="New words"]', { timeout: 15000 })
  await page.click('button:has-text("Practise")')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  const before = (await rows(page, 'attempts')).length
  for (let i = 0; i < 20 && (await rows(page, 'attempts')).length < before + 4; i++) await answerOne(page)
  await page.click('button[aria-label="End session"]')
  await page.waitForSelector('text=Session complete', { timeout: 10000 })
  const kv = await rows(page, 'kv')
  assert(kv.find((r) => r.key === 'course')?.value.lessons['l1-02-1'], 'lesson marked done')
  assert((await rows(page, 'srs')).some((c) => c.taught), 'lesson words joined the deck')
  await page.goto(BASE + '#/review')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  for (let i = 0; i < 3; i++) await answerOne(page)
  await page.click('button[aria-label="End session"]')
  await page.waitForSelector('text=Session complete', { timeout: 10000 }).catch(() => null)
})

check('an HSK 5 and an HSK 6 lesson (their data chunks and fonts must be in the precache)', async (page) => {
  for (const id of ['l5-01-1', 'l6-01-1']) {
    await page.goto(BASE + `#/lesson/${id}/read`)
    const guess = await page.waitForSelector('button:has-text("Guess first"), section[aria-label="New words"]', { timeout: 30000 })
    if ((await guess.textContent())?.includes('Guess first')) {
      await guess.click()
      await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
      for (let i = 0; i < 4 && (await page.$('button[aria-label="End session"]')); i++) await answerOne(page)
      if (await page.$('button[aria-label="End session"]')) await page.click('button[aria-label="End session"]')
      await page.waitForTimeout(500)
      if (await page.$('button:has-text("Learn the words")')) await page.click('button:has-text("Learn the words")')
    }
    await page.waitForSelector('section[aria-label="New words"]', { timeout: 15000 })
    await page.click('button:has-text("Practise")')
    await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
    for (let i = 0; i < 4; i++) await answerOne(page)
    await page.click('button[aria-label="End session"]')
    await page.waitForSelector('text=Session complete', { timeout: 10000 })
  }
  // the extended font subset is precached too: it must be loaded and usable offline
  const ok = await page.evaluate(async () => {
    await document.fonts.ready
    return document.fonts.check('20px "Longmen Song"', '与于')
  })
  assert(ok, 'extended Chinese font available offline')
})

check('a literary story and an idiom practice', async (page) => {
  await page.goto(BASE + '#/story/lit-04-kangqiao')
  await page.waitForSelector('a[href*="wikisource.org"]')
  assert((await page.$$('main button')).length > 50, 'the words are tappable')
  await page.goto(BASE + '#/idioms')
  await page.waitForSelector('text=Idioms and sayings')
  await page.click('text=Practise 10 idioms')
  await playSession(page, 3)
})

check('a Shanghainese lesson with its practice', async (page) => {
  await page.goto(BASE + '#/lesson/s1-01-1/read')
  await page.waitForSelector('section[aria-label="New phrases"]')
  await page.waitForSelector('text=no recording yet')
  await page.click('button:has-text("Practise")')
  await playSession(page, 8)
})

check('word pages: HSK 1 with strokes, HSK 6 without stroke data says so; dictionary search', async (page) => {
  await page.goto(BASE + '#/word/' + encodeURIComponent('书'))
  await page.waitForSelector('text=Examples')
  await page.waitForSelector('button[aria-label^="Stroke order of 书"] svg', { timeout: 10000 })
  // 犯罪 (HSK 6): both characters' stroke data is only in the runtime cache, which this fresh profile has not filled
  await page.goto(BASE + '#/word/' + encodeURIComponent('犯罪'))
  await page.waitForSelector('text=Examples')
  await page.waitForFunction(() => !document.body.innerText.includes('Loading…'), null, { timeout: 15000 })
  assert(!(await page.$("text=This page didn't load")), 'the word page crashed')
  await page.waitForSelector('text=Stroke order is not available offline', { timeout: 10000 }).catch(async () => {
    throw new Error('no offline note for the stroke data; page: ' + (await page.evaluate(() => document.querySelectorAll('.mi-grid').length + ' grids, notes ' + document.querySelectorAll('[role=note]').length)))
  })
  await page.goto(BASE + '#/dictionary?q=xue2sheng5')
  await page.waitForSelector('main a[href*="word"]')
  await page.goto(BASE + '#/dictionary?q=' + encodeURIComponent('student'))
  await page.waitForSelector('main a[href*="word"]')
})

check('the settings page shows the offline and install sections', async (page) => {
  await page.goto(BASE + '#/settings')
  await page.waitForSelector('text=Download for offline')
  await page.waitForSelector('text=Install the app')
})

check('reloading while offline still boots the app (navigation fallback)', async (page) => {
  for (const route of ['', '#/course', '#/word/' + encodeURIComponent('你')]) {
    await page.goto(BASE + route)
    await page.reload()
    await page.waitForSelector('header a[href$="#/"]', { timeout: 15000 })
  }
  // a deep link to a page that was never opened offline before (served by index.html)
  const r = await page.goto(BASE + 'index.html#/stats')
  assert(r?.ok(), 'index.html served offline')
  await page.waitForSelector('text=Stats', { timeout: 15000 }).catch(() => {})
})

check(
  'Settings → Download for offline saves every ext stroke file (online), with progress and a remembered done state',
  async (page) => {
    await page.goto(BASE + '#/settings')
    await page.click('[data-testid=download-row] button:has-text("Download stroke order for offline")')
    await page.waitForSelector('[data-testid=download-row] [role=status]', { timeout: 15000 })
    await page.waitForSelector('text=/All [\\d,]+ characters saved/', { timeout: 240000 })
    const total = JSON.parse(await readFile(join(copy, 'data/strokes-ext.json'), 'utf8')).chars
    const count = await page.evaluate(async () => (await (await caches.open('strokes-ext')).keys()).length)
    assert(count === Array.from(total).length, `strokes-ext holds ${count} of ${Array.from(total).length}`)
    const kv = await rows(page, 'kv')
    assert(kv.find((r) => r.key === 'offline:strokes')?.value.count === count, 'done state remembered')
    await page.reload()
    await page.waitForSelector('text=Saved on')
  },
  true,
)

check('after the download: the HSK 6 word page animates its strokes offline', async (page) => {
  await page.goto(BASE + '#/word/' + encodeURIComponent('犯罪'))
  await page.waitForSelector('main button[aria-label^="Stroke order of"] svg', { timeout: 15000 })
  assert(!(await page.$('[role=note]')), 'no missing-strokes note')
})

const server = await startServer(PORT, copy)
const browser = await chromium.launch()
let failed = 0
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  const page = await context.newPage()
  const errors = []
  const failures = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    // the browser's own "Failed to load resource" line for an expected-and-handled request
    if (/Failed to load resource/.test(m.text()) && expected(m.location().url)) return
    errors.push(`console: ${m.text()} ${m.location().url}`)
  })
  page.on('requestfailed', (r) => {
    if (!expected(r.url())) failures.push(`${r.url()} (${r.failure()?.errorText})`)
  })

  await warmUp(page)
  console.log(`✓ online: service worker in control, ${PRECACHE_COUNT} files precached`)
  await context.setOffline(true)
  errors.length = 0
  failures.length = 0

  for (const [name, fn, online] of checks) {
    await context.setOffline(!online)
    errors.length = 0
    failures.length = 0
    try {
      await fn(page)
      assert(!errors.length, `page errors: ${errors.join(' | ')}`)
      assert(!failures.length, `failed requests: ${failures.slice(0, 5).join(' | ')}`)
      console.log(`✓ ${name}`)
    } catch (e) {
      failed++
      await page.screenshot({ path: `e2e-failure-offline-${failed}.png` }).catch(() => {})
      console.log(`✗ ${name}\n  ${e.message}`)
    }
  }
} finally {
  await browser.close()
  server.kill()
  await removeDir(copy, { recursive: true, force: true })
}
console.log(failed ? `${failed} of ${checks.length} failed` : `all ${checks.length} offline checks passed`)
process.exit(failed ? 1 : 0)

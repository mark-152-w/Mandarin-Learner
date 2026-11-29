// End-to-end smoke test against the production build: `npm run build && npm run e2e`.
// Plain Playwright (no test runner): each check throws on failure, and any page error or console error fails the run.
// It runs at phone width (390 px).
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

// require, not import: it also finds a Playwright installed outside the project (NODE_PATH)
const { chromium } = createRequire(import.meta.url)('playwright')

const PORT = 4179
const BASE = `http://localhost:${PORT}/Mandarin-Learner/`

function startServer() {
  // vite itself, not through npx: killing an npx wrapper leaves the server running
  const proc = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' })
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite preview did not start')), 30000)
    proc.stdout.on('data', (d) => {
      if (String(d).includes(String(PORT))) {
        clearTimeout(t)
        resolve(proc)
      }
    })
    proc.on('exit', (code) => reject(new Error(`vite preview exited with ${code}`)))
  })
}

const assert = (cond, msg) => {
  if (!cond) throw new Error(msg)
}

/** Rows of an IndexedDB table in the app's database. */
const rows = (page, table) =>
  page.evaluate(
    (t) =>
      new Promise((res, rej) => {
        const r = indexedDB.open('longmen')
        r.onerror = () => rej(r.error)
        r.onsuccess = () => {
          const q = r.result.transaction(t).objectStore(t).getAll()
          q.onsuccess = () => res(q.result)
          q.onerror = () => rej(q.error)
        }
      }),
    table,
  )

/** Tap away a level-up or achievement celebration (it animates: click with force). */
async function dismissOverlays(page) {
  for (let k = 0; k < 3; k++) {
    const o = (await page.$('button.fixed.inset-0[aria-label="Continue"]')) ?? (await page.$('text=Tap to continue'))
    if (!o) return
    await o.click({ force: true }).catch(() => {})
    await page.waitForTimeout(250)
  }
}

/** Click, and if a celebration appears in the way, tap it away and click again. */
async function clickSafe(page, el) {
  try {
    await el.click({ timeout: 4000 })
  } catch {
    await dismissOverlays(page)
    await el.click({ timeout: 8000 })
  }
}

/** Answer whatever item is showing (right or wrong doesn't matter), then continue. Returns false at the summary. */
async function answerOne(page) {
  if (await page.$('text=Session complete')) return false
  // a level-up or achievement celebration covers the session until tapped (it animates: click with force)
  for (let k = 0; k < 3; k++) {
    const celebration = (await page.$('button.fixed.inset-0[aria-label="Continue"]')) ?? (await page.$('text=Tap to continue'))
    if (!celebration) break
    await celebration.click({ force: true }).catch(() => {})
    await page.waitForTimeout(250)
  }
  const toneGroups = await page.$$('main [role=group][aria-label^="Tone of syllable"]')
  // a matching grid: try each left item against the right ones until it's paired
  const matchCols = await page.$$('main .rounded-2xl .grid.grid-cols-2 > div.space-y-2')
  if (matchCols.length === 2) {
    for (let guard = 0; guard < 40; guard++) {
      const left = await matchCols[0].$('button:not([disabled])')
      if (!left) break
      await left.click()
      for (const r of await matchCols[1].$$('button:not([disabled])')) {
        await r.click()
        await page.waitForTimeout(120)
        if (await left.isDisabled().catch(() => true)) break
        await left.click().catch(() => {})
      }
    }
  } else if (toneGroups.length) {
    for (const g of toneGroups) await (await g.$('button:not([disabled])'))?.click()
  } else if (await page.$('input[aria-label="Your answer"]:not([readonly])')) {
    await page.fill('input[aria-label="Your answer"]', 'ni3')
    await page.keyboard.press('Enter')
  } else if (await page.$('button:has-text("Show me")')) {
    await page.click('button:has-text("Show me")')
  } else {
    const choice = await page.$('main .rounded-2xl .grid button:not([disabled])')
    if (choice) await clickSafe(page, choice)
    else {
      const any = await page.$('main .rounded-2xl button:not([disabled])')
      if (!any) return false
      await clickSafe(page, any)
      const check = await page.$('main button:has-text("Check"):not([disabled])')
      if (check) await clickSafe(page, check)
    }
  }
  const next = await page.waitForSelector('[role=status] button:has-text("Continue")', { timeout: 15000 }).catch(() => null)
  if (!next) return true
  const after = (await page.$('button.fixed.inset-0[aria-label="Continue"]')) ?? (await page.$('text=Tap to continue'))
  if (after) await after.click({ force: true }).catch(() => {})
  await clickSafe(page, next)
  return true
}

/** Answer until the summary shows (or `max` items), ending the session by hand if needed. */
async function playSession(page, max = 60) {
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  for (let i = 0; i < max; i++) {
    await page.waitForTimeout(150)
    if (await page.$('text=Session complete')) return
    if (!(await answerOne(page))) break
  }
  // end it by hand unless it ended itself; a celebration may be in the way, or the button may go as the session ends
  await dismissOverlays(page)
  if (!(await page.$('text=Session complete'))) {
    const end = await page.$('button[aria-label="End session"]')
    if (end) await end.click({ timeout: 5000 }).catch(async () => (await dismissOverlays(page), await page.$('button[aria-label="End session"]'))?.click({ timeout: 5000 }).catch(() => {}))
  }
  await dismissOverlays(page)
  await page.waitForSelector('text=Session complete', { timeout: 15000 })
}

const checks = []
const check = (name, fn) => checks.push([name, fn])

check('home loads with its rank, plan and navigation', async (page) => {
  await page.goto(BASE)
  await page.waitForSelector("text=Today's plan")
  await page.waitForSelector('text=童生')
  assert((await page.title()).includes('龙门'), 'page title')
  // nothing wider than the phone: no horizontal scroll
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert(overflow <= 0, `horizontal overflow of ${overflow}px`)
})

check('Unit 0: read a lesson, practise it, and it counts', async (page) => {
  await page.goto(BASE + '#/course')
  await page.click('text=Sounds and strokes')
  await page.waitForSelector('text=The four tones')
  await page.goto(BASE + '#/lesson/l1-00-2/read')
  await page.waitForSelector('text=One syllable, five words')
  await page.click('button:has-text("Practise")')
  await playSession(page)
  const course = (await rows(page, 'kv')).find((r) => r.key === 'course')
  assert(course?.value.lessons['l1-00-2'], 'lesson marked done')
})

check('HSK 1 lesson: guess first, meet the words and the grammar, practise, and the words join the deck', async (page) => {
  await page.goto(BASE + '#/unit/l1-01')
  await page.waitForSelector('text=People and family')
  await page.goto(BASE + '#/lesson/l1-01-1/read')
  await page.click('button:has-text("Guess first")')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  for (let i = 0; i < 12 && (await page.$('button[aria-label="End session"]')); i++) await answerOne(page)
  if (await page.$('button:has-text("Learn the words")')) await page.click('button:has-text("Learn the words")')
  await page.waitForSelector('section[aria-label="New words"]', { timeout: 15000 })
  await page.waitForSelector('text=是, 有 and 在')
  assert((await page.$$('section[aria-label="New words"] a[href*="word/"]')).length >= 10, 'word cards')
  await page.click('button:has-text("Practise")')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  // the drills are shuffled: keep going until a few answers are recorded (some item types the helper can't answer)
  const before = (await rows(page, 'attempts')).length
  for (let i = 0; i < 20 && (await rows(page, 'attempts')).length < before + 4; i++) await answerOne(page)
  await page.click('button[aria-label="End session"]')
  await page.waitForSelector('text=Session complete', { timeout: 10000 })
  const kv = await rows(page, 'kv')
  assert(kv.find((r) => r.key === 'course')?.value.lessons['l1-01-1'], 'lesson marked done')
  const taught = (await rows(page, 'srs')).filter((c) => c.taught)
  assert(taught.some((c) => c.lex === '我'), 'lesson words added to the deck as taught')
})

check('placement test adapts, places and marks units to test out', async (page) => {
  await page.goto(BASE + '#/placement')
  await page.click('button:has-text("Start")')
  for (let i = 0; i < 40 && !(await page.$('text=Your level')); i++) {
    const b = await page.waitForSelector('main .rounded-2xl button:not([disabled])', { timeout: 15000 }).catch(() => null)
    if (b) await b.click()
    await page.waitForTimeout(800)
  }
  await page.waitForSelector('text=Your level', { timeout: 10000 })
  assert((await rows(page, 'kv')).some((r) => r.key === 'placement' && /^L[1-7]$/.test(r.value.level)), 'placement stored')
  await page.click('button:has-text("Go to the course")')
  await page.waitForSelector('text=Sounds and strokes')
})

check('the measure-word, particle and character trainers run', async (page) => {
  for (const [t, m] of [['mw', 'nouns'], ['particles', 'de'], ['chars', 'look-alike']]) {
    await page.goto(BASE + `#/trainer/${t}`)
    await page.waitForSelector(`a[href*="trainer/${t}/${m}"]`)
    await page.goto(BASE + `#/trainer/${t}/${m}`)
    await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
    for (let i = 0; i < 3; i++) await answerOne(page)
    await page.click('button[aria-label="End session"]')
    await page.waitForSelector('text=Session complete', { timeout: 10000 })
  }
  const st = (await rows(page, 'kv')).find((r) => r.key === 'stats')?.value ?? {}
  assert(st.trainer_mw && st.trainer_particles && st.trainer_chars, `trainer stats: ${JSON.stringify(st).slice(0, 200)}`)
})

check('Shanghainese: the track, a lesson with its phrases (no recording yet), practice to a chest; the recorder', async (page) => {
  await page.goto(BASE + '#/course')
  await page.waitForSelector('text=Sounds of Shanghainese')
  await page.goto(BASE + '#/lesson/s1-01-1/read')
  await page.waitForSelector('section[aria-label="New phrases"]')
  await page.waitForSelector('text=no recording yet')
  assert((await page.$$('section[aria-label="New phrases"] ruby')).length >= 2, 'Wugniu over the characters')
  await page.click('button:has-text("Practise")')
  await playSession(page, 30)
  await page.waitForSelector('button[aria-label^="Open the"]', { timeout: 5000 })
  await page.click('button[aria-label^="Open the"]', { force: true })
  await page.waitForSelector('text=XP')
  assert((await rows(page, 'srs')).some((c) => c.kind === 'wu'), 'phrases joined the deck as wu cards')
  const st = (await rows(page, 'kv')).find((r) => r.key === 'stats')?.value ?? {}
  assert(st.wuCorrect >= 0, 'Shanghainese answers counted')
  await page.goto(BASE + '#/lesson/s1-00-5/read')
  await page.waitForSelector('text=Words share one contour')
  await page.waitForSelector('table')
  await page.goto(BASE + '#/settings/record')
  await page.waitForSelector('text=Record Shanghainese')
  await page.waitForSelector('button:has-text("Record")')
})

check('reader: a story with tappable words and a pinyin toggle, its questions, and a sentence set', async (page) => {
  await page.goto(BASE + '#/reader')
  await page.waitForSelector('a[href*="story/st-l1-01"]')
  await page.goto(BASE + '#/story/st-l1-01')
  await page.waitForSelector('text=My family')
  await page.click('main button[aria-label="医生"]')
  await page.waitForSelector('[role=dialog]:has-text("Word page")')
  await page.click('[role=dialog] button[aria-label="Close"]')
  await page.click('button:has-text("Pinyin: auto")')
  await page.waitForSelector('main ruby rt')
  await page.click('button:has-text("Pinyin: on")')
  await page.waitForFunction(() => !document.querySelector('main p.zh ruby'))
  await page.click('button:has-text("Answer 3 questions")')
  await playSession(page, 10)
  assert((await rows(page, 'kv')).find((r) => r.key === 'reader')?.value['st-l1-01']?.read, 'story marked read')
  await page.goto(BASE + '#/reader/set/L1/1')
  await page.waitForSelector('text=HSK 1 · set 1')
  await page.click('button:has-text("Check yourself")')
  await playSession(page, 10)
  assert((await rows(page, 'kv')).find((r) => r.key === 'reader')?.value['set:L1:1']?.read, 'set marked read')
})

check('listening: the page, a dictation session, a dialogue with its transcript hidden', async (page) => {
  await page.goto(BASE + '#/listening')
  await page.waitForSelector('text=Dialogues')
  await page.waitForSelector('a[href*="dialogue/st-l1-02"]')
  await page.goto(BASE + '#/dialogue/st-l1-02')
  await page.waitForSelector('button:has-text("Show the transcript")')
  await page.click('button:has-text("Show the transcript")')
  await page.waitForSelector('text=服务员：')
  // headless Chromium has no Mandarin voice: dictation then says so instead of starting
  await page.goto(BASE + '#/listen/dictation')
  const started = await Promise.race([
    page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 }).then(() => true),
    page.waitForSelector('text=These drills need a Mandarin voice', { timeout: 30000 }).then(() => false),
  ])
  if (started) {
    for (let i = 0; i < 2; i++) await answerOne(page)
    await page.click('button[aria-label="End session"]')
    await page.waitForSelector('text=Session complete', { timeout: 10000 })
  }
})

check('games: speed match, the arcade and the daily component puzzle run to a summary; the guardian of a gate', async (page) => {
  await page.goto(BASE + '#/games')
  await page.waitForSelector('a[href*="speed"]')
  // speed match: a couple of attempts, then end the round
  await page.goto(BASE + '#/speed')
  await page.click('button:has-text("Start")')
  await page.waitForSelector('button[aria-label="End round"]')
  for (let i = 0; i < 2; i++) {
    const left = await page.$$('main .grid.grid-cols-2 > div:first-child button:not([disabled])')
    const right = await page.$$('main .grid.grid-cols-2 > div:last-child button:not([disabled])')
    await left[0].click()
    await right[i].click()
    await page.waitForTimeout(500)
  }
  await page.click('button[aria-label="End round"]')
  await page.waitForSelector('text=Session complete', { timeout: 15000 })
  // the arcade: tap an answer, then end
  await page.goto(BASE + '#/arcade')
  await page.click('button:has-text("Start")')
  await page.waitForSelector('button[aria-label="End game"]')
  await page.waitForTimeout(1200)
  await (await page.waitForSelector('main .grid.grid-cols-2 button:not([disabled])', { timeout: 10000 })).click()
  await page.waitForTimeout(1300)
  await page.click('button[aria-label="End game"]')
  await page.waitForSelector('text=Session complete', { timeout: 15000 })
  // the daily component puzzle
  await page.goto(BASE + '#/puzzle/daily')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  for (let i = 0; i < 2; i++) await answerOne(page)
  await page.click('button[aria-label="End session"]')
  await page.waitForSelector('text=Session complete', { timeout: 10000 })
  assert((await rows(page, 'kv')).some((r) => r.key === 'puzzle:daily'), 'daily puzzle recorded')
  // a guardian: the unit page shows it, its page opens
  await page.goto(BASE + '#/unit/l1-02')
  await page.waitForSelector('text=The guardian of the gate')
  await page.goto(BASE + '#/boss/l1-02')
  await page.waitForSelector('main svg[aria-label="The boss"]', { timeout: 30000 })
})

check('cards and the garden', async (page) => {
  await page.goto(BASE + '#/cards')
  await page.waitForSelector('text=The twenty-four solar terms')
  assert((await page.$$('main svg')).length >= 60, 'every card drawn')
  await page.goto(BASE + '#/card/c-zodiac-dragon')
  await page.waitForSelector('text=All cards')
  await page.goto(BASE + '#/garden')
  await page.waitForSelector('svg[aria-label="Your garden"]')
  await page.waitForSelector('text=Moon gate')
})

check('review: new words join the deck and their cards play', async (page) => {
  await page.goto(BASE + '#/review')
  await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
  for (let i = 0; i < 4; i++) await answerOne(page)
  await page.click('button[aria-label="End session"]')
  // a new word's first card is a guess: a session of only wrong guesses has nothing to sum up and goes Home
  const shown = await Promise.race([page.waitForSelector('text=Session complete', { timeout: 10000 }).catch(() => null), page.waitForSelector("text=Today's plan", { timeout: 10000 }).catch(() => null)])
  assert(shown, 'neither the summary nor Home showed')
  assert((await rows(page, 'srs')).length >= 10, 'cards added')
  assert((await rows(page, 'reviews')).length >= 1, 'reviews recorded')
})

check('a word page shows the stroke animation, meanings and examples; search finds words', async (page) => {
  await page.goto(BASE + '#/word/' + encodeURIComponent('书'))
  await page.waitForSelector('text=Examples')
  await page.waitForSelector('button[aria-label^="Stroke order of 书"] svg', { timeout: 10000 })
  await page.waitForSelector('li:has-text("book")')
  await page.goto(BASE + '#/dictionary?q=xue2sheng5')
  await page.waitForSelector('main a[href*="word"]')
})

check('the tone trainer runs to a summary with a red envelope', async (page) => {
  await page.goto(BASE + '#/trainer/tones')
  await page.waitForSelector('text=Tone pairs')
  await page.goto(BASE + '#/trainer/tones/pairs')
  await playSession(page)
  await page.waitForSelector('button[aria-label^="Open the"]', { timeout: 5000 })
  // the envelope wobbles to invite a tap, so it is never "stable" for Playwright
  await page.click('button[aria-label^="Open the"]', { force: true })
  await page.waitForSelector('text=XP')
})

check('settings change the display; export, wipe and import round-trip', async (page) => {
  page.on('dialog', (d) => void d.accept())
  await page.goto(BASE + '#/settings')
  await page.waitForSelector('text=Pinyin over characters')
  await page.selectOption('select:near(:text("Pinyin over characters"))', 'never')
  await page.waitForFunction(() => !document.querySelector('main ruby'))
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Export progress")')])
  const file = await download.path()
  const backup = JSON.parse(await readFile(file, 'utf8'))
  assert(backup.app === 'longmen' && backup.tables.kv.some((r) => r.key === 'settings' && r.value.ruby === 'never'), 'backup contents')
  await page.click('button:has-text("Delete all progress")')
  await page.waitForSelector('text=All progress deleted')
  assert(!(await rows(page, 'kv')).some((r) => r.key === 'settings'), 'reset')
  await page.setInputFiles('input[type=file]', file)
  await page.waitForSelector('text=Progress imported')
  assert((await rows(page, 'kv')).some((r) => r.key === 'settings' && r.value.ruby === 'never'), 'import restored the settings')
})

check('phase 8: a literary text with its source, an S3 unit, HSK 5 and HSK 7–9 units', async (page) => {
  await page.goto(BASE + '#/reader')
  await page.click('button:has-text("Literature")')
  await page.waitForSelector('a[href*="story/lit-06-kongyiji-1"]')
  await page.goto(BASE + '#/story/lit-06-kongyiji-1')
  await page.waitForSelector('text=Lu Xun (1881–1936)')
  await page.waitForSelector('a[href*="wikisource.org"]')
  assert((await page.$$('main button[aria-label]')).length > 100, 'the words are tappable')
  await page.goto(BASE + '#/unit/s3-01')
  await page.waitForSelector('text=At the market')
  await page.goto(BASE + '#/unit/l5-01')
  await page.waitForSelector('text=HSK 5')
  await page.goto(BASE + '#/unit/l7-13')
  await page.waitForSelector('text=HSK 7–9')
})

check('idioms: the list opens a story, and the practice records 成语 answers', async (page) => {
  await page.goto(BASE + '#/idioms')
  await page.waitForSelector('text=Idioms and sayings')
  await page.click('button[aria-label^="画蛇添足"]')
  await page.waitForSelector('text=A snake has no feet')
  await page.click('button:has-text("歇后语")')
  await page.waitForSelector('button[aria-label^="王婆卖瓜"]')
  await page.click('text=Practise 10 idioms')
  const before = (await rows(page, 'attempts')).length
  await playSession(page, 3)
  const after = await rows(page, 'attempts')
  assert(after.length >= before + 2 && after.slice(before).every((r) => r.tags.includes('chengyu')), 'idiom answers are tagged chengyu')
})

check('the main pages render', async (page) => {
  for (const route of ['trophies', 'stats', 'attributions', 'settings', 'course', 'trainers', 'dictionary', 'unit/l3-05', 'trainer/chars', 'reader', 'listening', 'story/st-l4-04', 'games', 'cards', 'garden', 'idioms', 'story/lit-04-kangqiao', 'unit/s3-03', 'unit/l6-12', 'trainer/particles']) {
    await page.goto(BASE + '#/' + route)
    await page.waitForFunction(() => !document.body.innerText.includes('Loading…'), null, { timeout: 15000 })
    assert(!(await page.$("text=This page didn't load")), `${route} showed the error page`)
  }
  await page.goto(BASE + '#/attributions')
  await page.waitForSelector('text=Used while building the data, not shipped')
  await page.goto(BASE + '#/trophies')
  await page.waitForSelector('text=The examination ladder')
  // the subset fonts load and are used for Chinese text
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return ['Longmen Kai', 'Longmen Song'].map((f) => document.fonts.check(`20px "${f}"`, '童生'))
  })
  assert(fonts.every(Boolean), `Chinese fonts not loaded: ${fonts}`)
  assert((await page.$$('main svg.seal')).length >= 8, 'seals on the trophy page')
})

const server = await startServer()
const browser = await chromium.launch()
let failed = 0
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
  for (const [name, fn] of checks) {
    errors.length = 0
    try {
      await fn(page)
      assert(!errors.length, `page errors: ${errors.join(' | ')}`)
      console.log(`✓ ${name}`)
    } catch (e) {
      failed++
      // what the page looked like, for debugging (gitignored)
      await page.screenshot({ path: `e2e-failure-${failed}.png` }).catch(() => {})
      console.log(`✗ ${name}\n  ${e.message}`)
    }
  }
} finally {
  await browser.close()
  server.kill()
}
console.log(failed ? `${failed} of ${checks.length} failed` : `all ${checks.length} passed`)
process.exit(failed ? 1 : 0)

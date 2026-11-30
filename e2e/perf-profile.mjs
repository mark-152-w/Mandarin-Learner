// Ad-hoc profiler (not part of the suites): seeds a heavy learner's database, then times each route at 4× CPU throttle.
// node e2e/perf-profile.mjs [--empty] [route…]
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { answerOne, startServer } from './lib.mjs'

const PORT = 4188
const BASE = `http://localhost:${PORT}/Mandarin-Learner/`
const args = process.argv.slice(2)
const empty = args.includes('--empty')
const sessionArg = args.find((a) => a.startsWith('--session='))?.slice(10)
const ROUTES = args.filter((a) => !a.startsWith('--'))
const routes = ROUTES.length
  ? ROUTES
  : ['', 'review', 'course', 'unit/l2-03', 'lesson/l2-03-1/read', 'stats', 'trophies', 'settings', 'dictionary', 'word/学习', 'reader', 'story/l2-01', 'trainers', 'games', 'garden', 'cards', 'idioms', 'listening', 'boss/l1-01']

function seedData() {
  const words = ['L1', 'L2', 'L3', 'L4'].flatMap((l) => JSON.parse(readFileSync(`src/data/lexicon/${l}.json`, 'utf8')).words.map((w) => w.id)).slice(0, 2500)
  const now = Date.now()
  const DAY = 86400000
  const dirs = ['zh-en', 'audio', 'en-zh', 'py', 'tone', 'write']
  const srs = []
  const reviews = []
  let rid = 1
  words.forEach((lex, i) => {
    const added = now - 365 * DAY + i * 3 * 3600000
    for (const dir of dirs) {
      const mature = i < 2000
      const id = `vocab:${lex}:${dir}`
      srs.push({ id, kind: 'vocab', dir, lex, added, due: now + ((i * 7 + dir.length) % 60) * DAY - 20 * DAY, stability: mature ? 30 + (i % 50) : 2, difficulty: 5, elapsed_days: 3, scheduled_days: 10, learning_steps: 0, reps: 6, lapses: 0, state: mature ? 2 : 1, last_review: now - 5 * DAY })
      for (let k = 0; k < 5; k++) reviews.push({ id: rid++, card: id, ts: added + k * 9 * DAY, rating: 3, state: 2, scheduled_days: 9, ms: 4000 })
    }
  })
  const attempts = []
  for (let k = 0; k < 120000; k++) {
    const lex = words[k % words.length]
    attempts.push({ id: k + 1, ts: now - 365 * DAY + k * 260000, item: k % 2 ? `srs:vocab:${lex}:zh-en` : `gen:meaning:${lex}`, type: 'choice', level: 'L2', tags: ['vocab', 'g.le'], lex, correct: k % 5 !== 0, ms: 3000, xp: 5 })
  }
  const days = []
  const sessions = []
  for (let d = 0; d < 365; d++) {
    const t = now - d * DAY
    days.push({ day: new Date(t).toISOString().slice(0, 10), seconds: 1200, xp: 300, answers: 80, correct: 65, sessions: 3 })
    for (let s = 0; s < 3; s++) sessions.push({ id: d * 3 + s + 1, start: t - s * 3600000, end: t - s * 3600000 + 400000, kind: ['review', 'lesson', 'trainer-tones'][s], answered: 25, correct: 20, xp: 100, bestCombo: 8 })
  }
  const mastery = words.map((w) => ({ key: `lex:${w}`, kind: 'lex', attempts: 20, correct: 16, score: 0.8, last: now - DAY }))
  for (let t = 1; t <= 5; t++) mastery.push({ key: `tone:${t}`, kind: 'tone', attempts: 900, correct: 700, score: 0.78, last: now })
  for (const g of ['g.le', 'g.de', 'g.ba', 'g.bei', 'mw.个', 'tones', 'sandhi']) mastery.push({ key: `tag:${g}`, kind: 'tag', attempts: 200, correct: 150, score: 0.75, last: now - 3 * DAY })
  return { srs, reviews, attempts, days, sessions, mastery }
}

const server = await startServer(PORT, args.find((a) => a.startsWith('--dist='))?.slice(7) ?? 'dist')
const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.addInitScript(() => {
    const tally = (window.__idb = new Map())
    const name = (src) => (src instanceof IDBIndex ? `${src.objectStore.name}.${src.name}` : src.name)
    const bump = (k, n) => tally.set(k, (tally.get(k) ?? 0) + n)
    window.__pending = 0
    window.__lastIdb = 0
    const track = (req) => {
      window.__pending++
      const done = () => {
        window.__pending--
        window.__lastIdb = performance.now()
      }
      req.addEventListener('success', done)
      req.addEventListener('error', done)
    }
    for (const P of [IDBObjectStore.prototype, IDBIndex.prototype])
      for (const m of ['get', 'getAll', 'getAllKeys', 'count', 'put', 'add', 'delete']) {
        const orig = P[m]
        if (!orig) continue
        P[m] = function (...a) {
          const req = orig.apply(this, a)
          track(req)
          return req
        }
      }
    for (const P of [IDBObjectStore.prototype, IDBIndex.prototype]) {
      for (const m of ['getAll', 'getAllKeys']) {
        const orig = P[m]
        P[m] = function (...a) {
          const req = orig.apply(this, a)
          const k = `${m} ${name(this)}`
          req.addEventListener('success', () => bump(k, req.result.length))
          return req
        }
      }
      for (const m of ['openCursor', 'openKeyCursor']) {
        const orig = P[m]
        P[m] = function (...a) {
          const req = orig.apply(this, a)
          const k = `cursor ${name(this)}`
          req.addEventListener('success', () => {
            window.__lastIdb = performance.now()
            if (req.result) bump(k, 1)
          })
          return req
        }
      }
    }
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
  await page.goto(BASE)
  await page.waitForSelector('main')
  if (!empty) {
    const data = seedData()
    await page.evaluate(
      (data) =>
        new Promise((res, rej) => {
          const r = indexedDB.open('longmen')
          r.onerror = () => rej(r.error)
          r.onsuccess = () => {
            const tx = r.result.transaction(Object.keys(data), 'readwrite')
            for (const [t, rows] of Object.entries(data)) for (const row of rows) tx.objectStore(t).put(row)
            tx.oncomplete = () => res()
            tx.onerror = () => rej(tx.error)
          }
        }),
      data,
    )
    console.log(`seeded: ${data.srs.length} cards, ${data.reviews.length} reviews, ${data.attempts.length} attempts`)
  }
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  if (sessionArg) {
    await page.goto(BASE + '#/' + sessionArg)
    await page.waitForTimeout(4000)
    console.log((await page.innerText("main")).slice(0, 400))
    const start = await page.waitForSelector('button[aria-label="End session"], main button', { timeout: 30000 })
    if (!(await page.$('button[aria-label="End session"]'))) await start.click()
    await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
    await page.evaluate(() => window.__idb.clear())
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
    await cdp.send('Profiler.start')
    const times = []
    for (let i = 0; i < 15; i++) {
      const t = Date.now()
      if (!(await answerOne(page))) break
      times.push(Date.now() - t)
    }
    const { profile } = await cdp.send('Profiler.stop')
    console.log('per answer (ms):', times.join(' '))
    console.log('rows read during the session:', await page.evaluate(() => JSON.stringify([...window.__idb].sort((a, b) => b[1] - a[1]))))
    const self = new Map()
    const byId = new Map(profile.nodes.map((n) => [n.id, n]))
    const dt = profile.timeDeltas
    profile.samples.forEach((id, i) => {
      const n = byId.get(id)
      const f = n.callFrame
      const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`
      self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000)
    })
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(String(Math.round(v)).padStart(7), k)
    routes.length = 0
  }
  if (args.includes('--curve')) {
    const t = Date.now()
    await page.goto(BASE + '#/stats')
    await page.waitForSelector('text=Your forgetting curve', { timeout: 60000 })
    console.log('curve card after', Date.now() - t, 'ms:', (await page.innerText('main')).match(/From [^.]*reviews[^.]*/)?.[0])
    console.log('kv rows:', await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('longmen'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAll(); q.onsuccess = () => res(JSON.stringify(q.result.filter((x) => x.key.startsWith('memory:')).map((x) => [x.key, x.value.k ?? x.value, x.value.n]))) } })))
    routes.length = 0
  }
  for (const r of routes) {
    await page.goto('about:blank')
    if (args.includes('--cpu')) {
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
      await cdp.send('Profiler.start')
    }
    const t0 = Date.now()
    await page.goto(BASE + '#/' + r)
    await page.waitForSelector('main')
    // settle: no long task and no DOM change for 500 ms
    const settle = await page.evaluate(
      () =>
        new Promise((res) => {
          const start = performance.now()
          let last = performance.now()
          let blocking = 0
          const po = new PerformanceObserver((l) => {
            for (const e of l.getEntries()) {
              blocking += Math.max(0, e.duration - 50)
              last = performance.now()
            }
          })
          po.observe({ type: 'longtask', buffered: true })
          const mo = new MutationObserver(() => (last = performance.now()))
          mo.observe(document.body, { subtree: true, childList: true, characterData: true })
          const tick = () => (window.__pending === 0 && performance.now() - Math.max(last, window.__lastIdb) > 500 ? res({ settled: Math.round(Math.max(last, window.__lastIdb)), blocking: Math.round(blocking) }) : setTimeout(tick, 50))
          setTimeout(tick, 50)
          setTimeout(() => res({ settled: -1, blocking: Math.round(blocking), start }), 30000)
        }),
    )
    if (args.includes('--cpu')) {
      const { profile } = await cdp.send('Profiler.stop')
      const self = new Map()
      const byId = new Map(profile.nodes.map((n) => [n.id, n]))
      profile.samples.forEach((id, i) => {
        const f = byId.get(id).callFrame
        const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`
        self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000)
      })
      for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(String(Math.round(v)).padStart(7), k)
    }
    const idb = await page.evaluate(() => [...window.__idb].filter((x) => x[1] > 200).map((x) => x.join('=')).join(' '))
    console.log(`${('/' + r).padEnd(24)} ${idb}`)
    console.log(`${('/' + r).padEnd(24)} settled ${String(settle.settled).padStart(6)} ms  blocking ${String(settle.blocking).padStart(6)} ms  (wall ${Date.now() - t0} ms)`)
  }
} finally {
  await browser.close()
  server.kill()
}

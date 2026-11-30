// A patchy connection and bad links: no page may hang on "Loading…" or go blank (npm run build && npm run e2e:flaky).
// Each case is a first visit (no service worker) where one download fails once (it must heal), fails every time (the
// banner, or the page's error card), or the id in the address doesn't exist (a "no such…" message).
import { chromium } from 'playwright'
import { startServer } from './lib.mjs'

const PORT = 4179
const BASE = `http://localhost:${PORT}/Mandarin-Learner/`
const NONE = /^$/
// [route, requests to fail, how often, what the page must then show]
const cases = [
  ['review', /assets\/lex\/L1-/, 'once', /GUESS|CHOOSE|WHAT DOES/i],
  ['lesson/l1-01-1/read', /assets\/lex\/L1-/, 'once', /new words/],
  ['word/学习', /assets\/lex\/lexicon/, 'once', /to learn/],
  ['story/st-l1-01', /assets\/content\/st-l1-01/, 'once', /My family/],
  ['dictionary', /assets\/lex\/lexicon/, 'once', /10,969 words/],
  ['stats', /assets\/Stats-/, 'once', /Your stats/],
  ['trainer/tones/pairs', /assets\/lex\/L1-/, 'once', /CHOOSE THE TONES/i],
  ['', /assets\/index-.*\.js/, 'once', /Candidate/],
  ['review', /assets\/lex\/L1-/, 'always', /didn't download/],
  ['dictionary', /assets\/lex\/lexicon/, 'always', /didn't download/],
  ['stats', /assets\/Stats-/, 'always', /didn't load/],
  ['', /assets\/index-.*\.js/, 'always', /didn't finish downloading/],
  ['story/nope', NONE, 'never', /No such story/],
  ['dialogue/nope/quiz', NONE, 'never', /No such story/],
  ['lesson/nope/read', NONE, 'never', /Unknown lesson/],
  ['boss/nope', NONE, 'never', /Unknown unit/],
  ['trainer/nope/x', NONE, 'never', /Unknown practice/],
  ['reader/set/L9/99', NONE, 'never', /No such set/],
]

const server = await startServer(PORT, process.argv[2] ?? 'dist')
const browser = await chromium.launch()
let bad = 0
try {
  for (const [route, pattern, how, expect] of cases) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
    const page = await ctx.newPage()
    let failed = 0
    await page.route(pattern, (r) => (how === 'always' || (how === 'once' && !failed) ? (failed++, r.abort('connectionreset')) : r.continue()))
    await page.goto(BASE + '#/' + route).catch(() => {})
    // retries take 0.4 + 1.5 s; the blank-page check reloads once, 3 s after load
    const text = await page
      .waitForFunction((re) => new RegExp(re, 'i').test(document.body.innerText), expect.source, { timeout: 15000 })
      .then(() => null)
      .catch(async () => (await page.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 140))
    const ok = text === null && (how === 'never' || failed > 0)
    if (!ok) bad++
    console.log(`${ok ? '✓' : '✗'} /${route} (${how === 'never' ? 'unknown id' : `download fails ${how}`})${text ? `: shows "${text}"` : ''}`)
    await ctx.close()
  }
} finally {
  await browser.close()
  server.kill()
}
if (bad) {
  console.log(`${bad} of ${cases.length} failed`)
  process.exit(1)
}
console.log(`all ${cases.length} passed`)

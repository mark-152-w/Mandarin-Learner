// Accessibility audit of the production build: `npm run build && npm run e2e:a11y`.
// axe-core (WCAG 2.1 A/AA) on every main route in light and dark mode at 390 px, the six skins on Home, an in-session
// screen and its feedback, plus touch-target size, keyboard and reduced-motion checks. Exits 1 on any violation.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const axeSource = (await import('node:fs')).readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

const PORT = 4183
const BASE = `http://localhost:${PORT}/Mandarin-Learner/`

function startServer() {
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

const ROUTES = [
  '', 'course', 'unit/l1-02', 'unit/l5-01', 'unit/s3-01', 'lesson/l1-02-1/read', 'trainers', 'trainer/particles', 'trainer/tones',
  'dictionary?q=' + encodeURIComponent('书'), 'word/' + encodeURIComponent('书'), 'write/' + encodeURIComponent('书'), 'reader',
  'story/st-l4-04', 'story/lit-06-kongyiji-1', 'listening', 'games', 'cards', 'card/c-zodiac-dragon', 'garden', 'idioms', 'placement',
  'review', 'stats', 'trophies', 'settings', 'attributions', 'boss/l1-02',
]
const SKINS = ['porcelain', 'ink-wash', 'palace', 'bamboo', 'shanghai-nights', 'dunhuang']
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

let problems = 0
const report = (where, msg) => {
  problems++
  console.log(`✗ ${where}: ${msg}`)
}

async function settle(page) {
  await page.waitForFunction(() => !document.body.innerText.includes('Loading…'), null, { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(500)
}

async function axe(page, where) {
  await page.addScriptTag({ content: axeSource })
  const res = await page.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS)
  for (const v of res.violations) {
    const targets = v.nodes.slice(0, 6).map((n) => n.target.join(' ') + (n.any[0]?.message ? `  [${n.any[0].message}]` : '')).join('\n      ')
    report(where, `${v.id} (${v.impact}, ${v.nodes.length} nodes)\n      ${targets}`)
  }
  return res.violations.length
}

/** Visible controls under 44×44 CSS px. Inline text links in running text and the tappable story words are exempt. */
async function touchTargets(page) {
  return page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=switch]')) {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue
      if (el.closest('[aria-hidden=true]')) continue
      if (r.width >= 43.5 && r.height >= 43.5) continue
      // an input inside a 44px label (checkbox/switch wrapper) is fine
      const label = el.closest('label')
      if (label) {
        const lr = label.getBoundingClientRect()
        if (lr.width >= 43.5 && lr.height >= 43.5) continue
      }
      // inline text: a link or button sitting in a paragraph / the story text
      if (el.closest('p, li') && cs.display.startsWith('inline')) continue
      // the tappable words of a story or dialogue are inline text
      if (el.closest('p.zh')) continue
      // the Stats activity heatmap: 182 days in one grid, a single tab stop with arrow keys and a text description of the day
      if (el.hasAttribute('data-dense')) continue
      out.push(`${el.tagName.toLowerCase()}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label').slice(0, 24)}]` : ''} "${(el.textContent || '').trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)} ${cs.display}`)
    }
    return out
  })
}

const browser = await chromium.launch()
const server = await startServer()
const smallTargets = new Map()
try {
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const errors = []
    // a chunk request cut off by the next navigation is not an app error
    page.on('pageerror', (e) => !/dynamically imported module/.test(e.message) && errors.push(e.message))
    for (const route of ROUTES) {
      const where = `${scheme} #/${route}`
      await page.goto(BASE + '#/' + route)
      await settle(page)
      await axe(page, where)
      if (scheme === 'light') {
        for (const t of await touchTargets(page)) smallTargets.set(`${t}`, (smallTargets.get(t) ?? new Set()).add(route || 'home'))
      }
    }

    // an in-session screen: the first practice item, then its feedback
    await page.goto(BASE + '#/lesson/l1-00-2/practice')
    await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
    await page.waitForTimeout(600)
    await axe(page, `${scheme} practice item`)
    if (scheme === 'light') for (const t of await touchTargets(page)) smallTargets.set(t, (smallTargets.get(t) ?? new Set()).add('practice'))
    const choice = await page.$('main .rounded-2xl .grid button:not([disabled])')
    if (choice) await choice.click()
    else if (await page.$('input[aria-label="Your answer"]:not([readonly])')) {
      await page.fill('input[aria-label="Your answer"]', 'ni3')
      await page.keyboard.press('Enter')
    } else if (await page.$('button:has-text("Show me")')) await page.click('button:has-text("Show me")')
    await page.waitForSelector('[role=status] button:has-text("Continue")', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(500)
    await axe(page, `${scheme} practice feedback`)
    if (errors.length) report(scheme, `page errors: ${errors.join(' | ')}`)
    await context.close()
  }

  // the six skins, light and dark, on Home
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    for (const skin of SKINS) {
      await page.goto(BASE)
      await settle(page)
      await page.evaluate((s) => (document.documentElement.dataset.skin = s), skin)
      await page.waitForTimeout(150)
      await axe(page, `${scheme} skin ${skin} home`)
    }
    await context.close()
  }

  // keyboard: Tab reaches every control on Home and on a practice item; focus is visible; a choice item is answerable
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const tabAll = async (where) => {
      const total = await page.evaluate(() => {
        const ok = (el) => {
          const r = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.disabled && !el.closest('[aria-hidden=true],[inert]') && el.tabIndex >= 0
        }
        return [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter(ok).length
      })
      const seen = new Set()
      let noRing = 0
      await page.evaluate(() => document.activeElement?.blur())
      for (let i = 0; i < total + 12; i++) {
        await page.keyboard.press('Tab')
        const info = await page.evaluate(() => {
          const el = document.activeElement
          if (!el || el === document.body) return null
          const cs = getComputedStyle(el)
          const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
          const path = []
          for (let n = el; n && n !== document.body; n = n.parentElement) path.push(n.tagName + [...n.parentElement.children].indexOf(n))
          return { id: path.join('>'), ring, name: `${el.tagName.toLowerCase()} ${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}` }
        })
        if (!info) continue
        if (seen.has(info.id)) break
        seen.add(info.id)
        if (!info.ring) {
          noRing++
          report(where, `no visible focus ring on ${info.name}`)
        }
      }
      // reachable = everything tabbable that is not skipped; allow a few controls hidden by overflow
      if (seen.size < total * 0.9) report(where, `Tab reached ${seen.size} of ${total} controls`)
      console.log(`  keyboard ${where}: reached ${seen.size}/${total}, ${noRing} without a ring`)
    }
    await page.goto(BASE)
    await settle(page)
    await tabAll('home')
    await page.goto(BASE + '#/lesson/l1-00-2/practice')
    await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
    await page.waitForTimeout(600)
    await tabAll('practice item')
    // answer with the keyboard alone: find the first choice, focus it, press Enter
    await page.goto(BASE + '#/lesson/l1-00-2/practice')
    await page.waitForSelector('button[aria-label="End session"]', { timeout: 30000 })
    await page.waitForTimeout(600)
    let answered = false
    for (let item = 0; item < 6 && !answered; item++) {
      const inp = await page.$('input[aria-label="Your answer"]:not([readonly])')
      const choice = await page.$('main .rounded-2xl .grid button:not([disabled])')
      if (inp) {
        await inp.focus()
        await page.keyboard.type('ni3')
        await page.keyboard.press('Enter')
      } else if ((await page.$$('main [role=group][aria-label^="Tone of syllable"]')).length) {
        // a tone item: one choice per syllable (its buttons also match the plain-choice selector, so test it first)
        for (const g of await page.$$('main [role=group][aria-label^="Tone of syllable"]')) {
          await (await g.$('button:not([disabled])')).focus()
          await page.keyboard.press('Enter')
        }
      } else if (choice) {
        await choice.focus()
        await page.keyboard.press(item % 2 ? 'Space' : 'Enter')
      } else if (await page.$('button:has-text("Show me")')) {
        await page.focus('button:has-text("Show me")')
        await page.keyboard.press('Enter')
      } else {
        console.log('  keyboard: unhandled item:', (await page.$eval('main', (m) => m.innerText)).slice(0, 160))
        break
      }
      answered = !!(await page.waitForSelector('[role=status] button:has-text("Continue")', { timeout: 5000 }).catch(() => null))
      if (answered) {
        // Continue is reachable by keyboard: Tab to it (or it has focus) and Enter
        const cont = await page.$('[role=status] button:has-text("Continue")')
        await cont.focus()
        await page.keyboard.press('Enter')
        await page.waitForTimeout(400)
      }
    }
    if (!answered) report('keyboard', 'an item could not be answered with the keyboard alone')
    else console.log('  keyboard: answered an item (Enter/Space/typing) and continued')
    await context.close()
  }

  // reduced motion: nothing animates on pages that animate by default
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    for (const route of ['', 'trophies', 'cards', 'card/c-zodiac-dragon', 'garden', 'trainer/tones/pairs']) {
      await page.goto(BASE + '#/' + route)
      await settle(page)
      const running = await page.evaluate(() =>
        document.getAnimations().filter((a) => a.playState === 'running' && !(a.effect?.getTiming().duration === 0)).map((a) => `${a.animationName ?? a.transitionProperty} on ${a.effect?.target?.tagName}.${String(a.effect?.target?.className?.baseVal ?? a.effect?.target?.className).slice(0, 30)}`),
      )
      if (running.length) report(`reduced-motion #/${route}`, `still animating: ${running.slice(0, 5).join(', ')}`)
    }
    await context.close()
  }
} finally {
  await browser.close()
  server.kill()
}

if (smallTargets.size) {
  console.log(`\nTouch targets under 44×44 px (${smallTargets.size}):`)
  for (const [t, where] of smallTargets) console.log(`  ${t}   [${[...where].slice(0, 4).join(', ')}]`)
  problems += smallTargets.size
}
console.log(problems ? `\n${problems} problem(s)` : '\nall accessibility checks passed')
process.exit(problems ? 1 : 0)

// Helpers shared by the Playwright scripts (smoke.mjs, offline.mjs): a preview server, IndexedDB rows, answering sessions.
import { spawn } from 'node:child_process'

export function startServer(PORT, outDir = 'dist') {
  // vite itself, not through npx: killing an npx wrapper leaves the server running
  const proc = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--outDir', outDir], { stdio: 'pipe' })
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

export const assert = (cond, msg) => {
  if (!cond) throw new Error(msg)
}

/** Rows of an IndexedDB table in the app's database. */
export const rows = (page, table) =>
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
export async function dismissOverlays(page) {
  for (let k = 0; k < 3; k++) {
    const o = (await page.$('button.fixed.inset-0[aria-label="Continue"]')) ?? (await page.$('text=Tap to continue'))
    if (!o) return
    await o.click({ force: true }).catch(() => {})
    await page.waitForTimeout(250)
  }
}

/** Click, and if a celebration appears in the way, tap it away and click again. */
export async function clickSafe(page, el) {
  try {
    await el.click({ timeout: 4000 })
  } catch {
    await dismissOverlays(page)
    await el.click({ timeout: 8000 })
  }
}

/** Answer whatever item is showing (right or wrong doesn't matter), then continue. Returns false at the summary. */
export async function answerOne(page) {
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
export async function playSession(page, max = 60) {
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


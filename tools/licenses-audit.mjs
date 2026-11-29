// Licence audit of the built site: every file in dist/ must map to a known source with an allowed licence, and
// nothing from a build-only source may ship. Runs at the end of `npm run build`; exit 1 fails the build.
//   node tools/licenses-audit.mjs [dist]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

export const ALLOWED = [/^MIT$/, /^ISC$/, /^BSD/, /^Apache/, /^CC0/, /^CC BY 2\.0 FR$/, /^CC BY(-SA)? 4\.0/, /^SIL OFL 1\.1$/, /^LGPL-3\.0$/, /^Arphic Public License$/, /^Public domain$/]
export const REJECTED = /\bNC\b|\bND\b|non-?commercial|no-?deriv|unlicensed|all rights reserved|permission/i

const sources = JSON.parse(readFileSync('tools/sources.json', 'utf8'))
// sources that aren't data downloads: the app's own code and art, the bundled npm packages, the Latin font
const BUILT_IN = {
  app: { licence: 'MIT', name: "龙门's own code, styles and icons" },
  packages: { licence: 'MIT', name: 'bundled npm packages (React, Dexie, ts-fsrs, Workbox, hanzi-writer…), notices in third-party-licenses.txt' },
  'font-latin': { licence: 'SIL OFL 1.1', name: 'EB Garamond (Fontsource)' },
  notices: { licence: 'Public domain', name: 'licence texts and credit lists' },
}

/** Which sources a shipped file comes from. Order matters: the first matching rule wins. */
export const RULES = [
  [/^assets\/lex\/.*\.js$/, ['hsk', 'cedict']],
  [/^assets\/sent\/.*\.js$/, ['tatoeba', 'hsk', 'cedict']],
  // hand-written content: Mandarin pinyin from CC-CEDICT, Shanghainese Wugniu from Wiktionary
  [/^assets\/content\/.*\.js$/, ['app', 'cedict', 'wiktionary']],
  [/^assets\/longmen-kai-.*\.woff2$/, ['font-kai']],
  [/^assets\/longmen-song-.*\.woff2$/, ['font-song']],
  [/^assets\/eb-garamond-.*\.woff2?$/, ['font-latin']],
  [/^assets\/index-.*\.js$/, ['app', 'packages', 'hsk', 'cedict']], // the search index and syllable list can be inlined
  [/^assets\/.*\.(js|css)$/, ['app', 'packages']],
  [/^data\/chars\.json$/, ['makemeahanzi', 'wiktionary']],
  [/^data\/strokes-ext\.json$/, ['app']],
  [/^wu\/phrases\/manifest\.json$/, ['app']],
  // native-speaker recordings: their own entry in tools/sources.json (speaker, licence) once there are any
  [/^wu\/phrases\/.+\.(mp3|m4a|ogg|wav|webm)$/, ['wu-recordings']],
  [/^strokes\/(core|ext)\/.+\.json$/, ['strokes']],
  [/^strokes\/ARPHICPL\.TXT$/, ['notices']],
  [/^data\/.*\.txt$/, ['notices']],
  [/^fonts\/OFL-.*\.txt$/, ['notices']],
  [/^credits\/.*\.txt$/, ['notices']],
  [/^third-party-licenses\.txt$/, ['notices']],
  [/^(index\.html|sw\.js|workbox-.*\.js|registerSW\.js|manifest\.webmanifest|favicon\.svg|icons\/.*\.png)$/, ['app', 'packages']],
]

export function audit(dist = 'dist') {
  const problems = []
  const used = new Map()
  const walk = function* (d) {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) yield* walk(p)
      else yield relative(dist, p)
    }
  }
  for (const file of walk(dist)) {
    const rule = RULES.find(([re]) => re.test(file))
    if (!rule) {
      problems.push(`${file}: no licence rule says where it comes from`)
      continue
    }
    for (const key of rule[1]) {
      const src = sources[key] ?? BUILT_IN[key]
      if (!src) {
        problems.push(`${file}: source "${key}" isn't in tools/sources.json`)
        continue
      }
      if (src.buildOnly) problems.push(`${file}: "${key}" is build-only and must not ship`)
      if (!ALLOWED.some((re) => re.test(src.licence)) || REJECTED.test(src.licence)) problems.push(`${file}: "${key}" has licence "${src.licence}", which isn't allowed`)
      used.set(key, (used.get(key) ?? 0) + 1)
    }
  }
  return { problems, used }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dist = process.argv[2] ?? 'dist'
  if (!existsSync(dist)) {
    console.error(`licence audit: ${dist}/ not found (run vite build first)`)
    process.exit(1)
  }
  const { problems, used } = audit(dist)
  for (const p of problems.slice(0, 50)) console.log(`licence audit: ${p}`)
  console.log(`licence audit: ${[...used].map(([k, n]) => `${k} ${n}`).join(', ')}; ${problems.length} problems`)
  process.exitCode = problems.length ? 1 : 0
}

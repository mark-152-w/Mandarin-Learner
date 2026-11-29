// Lists the characters whose stroke data is runtime-cached (public/strokes/ext) in public/data/strokes-ext.json, so
// Settings → "Download for offline" knows what to fetch. Runs in `npm run build`; the output is gitignored.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'

const chars = readdirSync('public/strokes/ext')
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
  .sort()
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/strokes-ext.json', JSON.stringify({ chars: chars.join('') }))
console.log(`strokes-ext.json: ${chars.length} characters`)

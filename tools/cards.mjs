// The card index: `node tools/cards.mjs` (after fill-pinyin) builds src/data/cards-index.json from
// src/data/content/cards/*.json: every set with its cards' names, rarities and art, without the blurbs (those load
// with the set's file when a card is opened). Exit 1 if a name has no pinyin yet or an id repeats.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const DIR = 'src/data/content/cards'
const problems = []
const ids = new Set()
const sets = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => {
    const s = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'))
    if (!s.title.py) problems.push(`${f}: the title has no pinyin (run node tools/fill-pinyin.mjs ${DIR}/${f})`)
    return {
      id: s.id, title: s.title, bonusXp: s.bonusXp, kind: s.kind, file: f.replace(/\.json$/, ''),
      cards: s.cards.map((c) => {
        if (ids.has(c.id)) problems.push(`${f}: card ${c.id} twice`)
        ids.add(c.id)
        if (!c.name.py) problems.push(`${f}: ${c.id} has no pinyin`)
        return { id: c.id, name: c.name, rarity: c.rarity, art: c.art, level: 'L1' }
      }),
    }
  })
// the order sets are shown in
const ORDER = ['zodiac', 'terms', 'novels', 'shanghai', 'idioms']
sets.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
writeFileSync('src/data/cards-index.json', JSON.stringify(sets, null, 1) + '\n')
console.log(`cards: ${sets.length} sets, ${ids.size} cards; ${problems.length} problems`)
for (const p of problems) console.log(`problem: ${p}`)
process.exitCode = problems.length ? 1 : 0

// Credit every shipped Tatoeba sentence and its translations: public/credits/tatoeba.txt (run after sentences.mjs).
// A test fails if the list is stale.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

export function creditText(rows) {
  const lines = rows.map(([id, user, enIds, enUsers]) => `${id}\t${user || 'unknown'}\t${enIds.map((e, i) => `${e} ${enUsers[i] || 'unknown'}`).join(', ')}`)
  const authors = new Set(rows.flatMap(([, u, , eu]) => [u, ...eu]).filter(Boolean))
  return `﻿Tatoeba sentences in 龙门 (Lóngmén)

${rows.length} Mandarin sentences from Tatoeba (https://tatoeba.org), each with up to three English translations, are
used unchanged under the Creative Commons Attribution 2.0 France licence (https://creativecommons.org/licenses/by/2.0/fr/).
Some English translations are CC0. Changes: pinyin and word boundaries were added; nothing in the text was altered.
Each line: sentence number, its author, then each translation's number and author. A sentence's page is
https://tatoeba.org/en/sentences/show/<number>. ${authors.size} contributors in all; thank you.

${lines.join('\n')}
`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = JSON.parse(readFileSync('tools/reports/tatoeba-shipped.json', 'utf8'))
  mkdirSync('public/credits', { recursive: true })
  writeFileSync('public/credits/tatoeba.txt', creditText(rows))
  console.log(`public/credits/tatoeba.txt: ${rows.length} sentences`)
}

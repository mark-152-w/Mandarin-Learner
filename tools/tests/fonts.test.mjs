import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as fontkit from 'fontkit'
import { collectFontChars } from '../font-chars.mjs'

const cmap = (file) => new Set(fontkit.openSync(file).characterSet)
const kai = new Set([...cmap('src/fonts/longmen-kai-core.woff2'), ...cmap('src/fonts/longmen-kai-ext.woff2')])
const song = new Set([...cmap('src/fonts/longmen-song-core.woff2'), ...cmap('src/fonts/longmen-song-ext.woff2')])
const kaiCore = cmap('src/fonts/longmen-kai-core.woff2')

test('the font subsets cover every character in the shipped data and UI', () => {
  const { core, ext } = collectFontChars()
  const all = [...core, ...ext]
  const noKai = all.filter((c) => !kai.has(c.codePointAt(0)))
  assert.deepEqual(noKai, [], `missing from Longmen Kai (re-run node tools/font-chars.mjs && python3 tools/fonts.py): ${noKai.join('')}`)
  // Song falls back to Kai for the odd component glyph Noto Serif SC lacks
  const neither = all.filter((c) => !song.has(c.codePointAt(0)) && !kai.has(c.codePointAt(0)))
  assert.deepEqual(neither, [])
  const notCore = core.filter((c) => !kaiCore.has(c.codePointAt(0)))
  assert.deepEqual(notCore, [], `UI and HSK 1–4 characters must be in the precached subset: ${notCore.join('')}`)
})

test('the subsets carry no reserved font name', () => {
  for (const f of ['kai-core', 'kai-ext', 'song-core', 'song-ext']) {
    const font = fontkit.openSync(`src/fonts/longmen-${f}.woff2`)
    assert.match(font.familyName, /^Longmen (Kai|Song)$/)
    assert.doesNotMatch(`${font.familyName} ${font.fullName} ${font.postscriptName}`, /LXGW|霞鹜|霞鶩|Noto/i)
  }
})

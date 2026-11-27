import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isWiktionaryReading, loadWiktionaryCache, wiktionaryChecks, wuReading } from '../lib/wuphrase.mjs'

const wk = loadWiktionaryCache()

test('a phrase reads as its Wiktionary words, punctuation skipped', () => {
  const r = wuReading('侬好！', wk)
  assert.equal(r.rom, '⁶non ⁵hau')
  assert.deepEqual(r.missing, [])
  assert.equal(wuReading('我是上海人。', wk, { 我: 'ngu' }).rom, '⁶ngu ⁶zy ⁶zaon-he₅-gnin₆')
})

test('pick chooses among Wiktionary readings, and a pick that is not one of them is reported', () => {
  assert.equal(wuReading('伊', wk, { 伊: 'yi' }).rom, '⁶yi')
  assert.equal(wuReading('伊', wk, { 伊: 'zzz' }).badPicks.length, 1)
})

test('seg forces word boundaries', () => {
  assert.notDeepEqual(wuReading('几个人', wk).words.map((x) => x.w), ['几', '个', '人'])
  assert.deepEqual(wuReading('几个人', wk, {}, '几|个|人').words.map((x) => x.w), ['几', '个', '人'])
})

test('the Wiktionary checks flag several readings, split words and runs of single characters', () => {
  const p = { wu: '我', kind: 'word' }
  assert.match(wiktionaryChecks(p, wuReading('我', wk)).map((x) => x.text).join(), /readings for 我/)
  const split = { wu: '辣海', kind: 'word' }
  assert.match(wiktionaryChecks(split, wuReading('辣海', wk)).map((x) => x.text).join(), /as one word/)
  const run = { wu: '伊辣海伐', kind: 'sentence' }
  assert.match(wiktionaryChecks(run, wuReading('伊辣海伐', wk, { 伊: 'yi', 伐: 'va' })).map((x) => x.text).join(), /per character/)
})

test('inline {{wu:…|…}} must be one of Wiktionary’s readings per word', () => {
  assert.ok(isWiktionaryReading('侬好', '⁶non ⁵hau', wk))
  assert.ok(isWiktionaryReading('伊', '⁶yi', wk))
  assert.ok(!isWiktionaryReading('侬好', '⁵non ⁵hau', wk))
  assert.ok(!isWiktionaryReading('侬好', '⁶non', wk))
})

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { parseWiktionaryWugniu, qianToWugniu, wiktionaryToneless, yahweToWugniu } from '../lib/wu.mjs'

test('Wiktionary Wugniu: tones per syllable and sandhi domains', () => {
  assert.deepEqual(parseWiktionaryWugniu('⁶zaon-he₅'), [{ s: 'zaon', t: 6, domain: 0 }, { s: 'he', t: 5, domain: 0 }])
  assert.deepEqual(parseWiktionaryWugniu('⁶non ⁵hau').map((x) => [x.s, x.t, x.domain]), [['non', 6, 0], ['hau', 5, 1]])
  assert.equal(wiktionaryToneless('⁷aq-laq₈'), 'aq laq')
})

// pairs observed in the sources, with Wiktionary's spelling as the target
test('the Wu Chinese Society spelling converts to Wugniu', () => {
  for (const [a, b] of [['non', 'non'], ['nyin', 'gnin'], ['nyih', 'gniq'], ['veh', 'veq'], ['sae', 'se'], ['thie', 'thi'], ['paeh', 'paq'], ['syu', 'sy'], ['ciau kuae', 'ciau kue'], ['zin', 'zhin'], ['tshih', 'chiq'], ['nyu', 'gniu'], ['yuin', 'yun'], ["a 'la", 'a la']])
    assert.equal(yahweToWugniu(a), b, a)
})

test('Qian Nairong’s spelling converts to Wugniu', () => {
  for (const [a, b] of [['nong', 'non'], ['fhek', 'veq'], ['shy', 'zy'], ['dhi', 'di'], ['hhok', 'ghoq'], ['yhak', 'yaq'], ['nin', 'gnin'], ['jiao gue', 'ciau kue'], ['qik', 'chiq'], ['bak', 'paq'], ['zong', 'tson'], ['co zy', 'tsho tsy'], ['shang he nin', 'zaon he gnin'], ['ju', 'ciu'], ['lyu', 'liu'], ['hun', 'huen'], ['wu', 'u']])
    assert.equal(qianToWugniu(a), b, a)
})

test('both converted lists agree with Wiktionary on at least 90% of shared words', { skip: !existsSync('tools/raw/wiktionary/wu.jsonl') && 'raw sources not fetched' }, async () => {
  const { agreement, loadWiktionaryWu } = await import('../wu.mjs')
  const { loadRime } = await import('../lib/wu.mjs')
  const wk = loadWiktionaryWu()
  for (const [file, conv] of [['tools/raw/wu/yahwe_zaonhe.dict.yaml', yahweToWugniu], ['tools/raw/wu/qiannairong.dict.yaml', qianToWugniu]]) {
    const a = agreement(wk, loadRime(file), conv)
    assert.ok(a.ok / a.n >= 0.9, `${file}: ${a.ok}/${a.n}`)
  }
})

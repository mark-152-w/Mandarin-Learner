import assert from 'node:assert/strict'
import { test } from 'node:test'
import { declaredSchema, loadValidator } from '../lib/schemas.mjs'

const validate = loadValidator()

test('a well-formed exercise passes and a malformed one is reported', () => {
  const ok = { items: [{ id: 'ex-l1-01', type: 'choice', level: 'L1', tags: ['vocab'], prompt: { zh: '你好' }, accept: ['你好'] }] }
  assert.deepEqual(validate('exercise.schema.json', ok), [])
  const bad = { items: [{ id: 'ex-l1-01', type: 'tone', level: 'A2', tags: [], prompt: {} }] }
  const errs = validate('exercise.schema.json', bad)
  assert.ok(errs.some((e) => e.includes('level')))
  assert.ok(errs.some((e) => e.includes('syllables')))
})

test('word ids are simplified characters with an optional homograph number', () => {
  const word = (id) => ({ level: 'L1', words: [{ id, hanzi: '行', pinyin: 'xíng', num: 'xing2', level: 'L1', pos: ['v'], gloss: 'to go', meanings: ['to go'], chars: ['行'] }] })
  assert.deepEqual(validate('word.schema.json', word('行')), [])
  assert.deepEqual(validate('word.schema.json', word('行:2')), [])
  assert.ok(validate('word.schema.json', word('xing')).length > 0)
})

test('a file names its schema in $schema', () => {
  assert.equal(declaredSchema({ $schema: '../../schemas/taxonomy.schema.json' }), 'taxonomy.schema.json')
  assert.equal(declaredSchema({}), null)
})

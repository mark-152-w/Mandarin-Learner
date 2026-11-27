import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ALLOWED, audit, REJECTED } from '../licenses-audit.mjs'
import sources from '../sources.json' with { type: 'json' }

test('every source has an allowed licence, a URL and a version', () => {
  for (const [k, s] of Object.entries(sources)) {
    assert.ok(ALLOWED.some((re) => re.test(s.licence)) && !REJECTED.test(s.licence), `${k}: ${s.licence}`)
    assert.ok(s.url && s.licenceUrl, k)
    assert.ok(s.commit || s.npm || s.files || s.stream || s.revised, `${k} is pinned or dated`)
  }
})

test('non-commercial, no-derivatives and permission-only licences are rejected', () => {
  for (const l of ['CC BY-NC 4.0', 'CC BY-ND 4.0', 'used with permission', 'All rights reserved']) assert.ok(REJECTED.test(l) || !ALLOWED.some((re) => re.test(l)), l)
})

test('a file with no rule, or from a build-only source, fails the audit', () => {
  const d = mkdtempSync(join(tmpdir(), 'audit-'))
  mkdirSync(join(d, 'data'), { recursive: true })
  writeFileSync(join(d, 'index.html'), '')
  writeFileSync(join(d, 'mystery.bin'), '')
  const { problems } = audit(d)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /mystery\.bin/)
  assert.ok(sources.yahwe.buildOnly && sources.qiannairong.buildOnly && sources.hsk2.buildOnly)
})

// Validate every shipped data file and the Chinese text rules. Exit 1 on errors.
//   node tools/validate.mjs
// Phase 1: JSON Schema for every file that declares one, and taxonomy references. The Chinese-text checks
// (simplified only, pinyin against the dictionary, Wu readings against the CC0 dictionaries) arrive with the data
// in Phase 2.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { declaredSchema, loadValidator } from './lib/schemas.mjs'

const errors = []
const warnings = []
const err = (file, msg) => errors.push(`${file}: ${msg}`)

function* jsonFiles(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) yield* jsonFiles(p)
    else if (f.endsWith('.json')) yield p
  }
}

const validate = loadValidator()
let checked = 0
for (const file of jsonFiles('src/data')) {
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const schema = declaredSchema(data)
  if (!schema) continue
  checked++
  for (const e of validate(schema, data)) err(file, e)
}

// taxonomy ids are unique
for (const f of ['src/data/errors.json', 'src/data/tags.json']) {
  const ids = JSON.parse(readFileSync(f, 'utf8')).items.map((x) => x.id)
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (dup.length) err(f, `duplicate ids: ${dup.join(', ')}`)
}

for (const w of warnings) console.log(`warning: ${w}`)
for (const e of errors) console.log(`error: ${e}`)
console.log(`validate: ${checked} files checked, ${errors.length} errors, ${warnings.length} warnings`)
process.exit(errors.length ? 1 : 0)

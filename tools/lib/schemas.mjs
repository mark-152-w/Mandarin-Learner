// JSON Schema validation for every data file, against schemas/*.schema.json (draft 2020-12).
import Ajv2020 from 'ajv/dist/2020.js'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export function loadValidator(dir = 'schemas') {
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.schema.json'))) ajv.addSchema(JSON.parse(readFileSync(join(dir, f), 'utf8')), f)
  /** Errors for `data` against `schema` (a file name in schemas/), as readable lines. */
  return (schema, data) => {
    const v = ajv.getSchema(schema)
    if (!v) throw new Error(`no schema ${schema}`)
    return v(data) ? [] : v.errors.map((e) => `${e.instancePath || '/'} ${e.message}${e.params?.allowedValues ? `: ${e.params.allowedValues.join(', ')}` : ''}`)
  }
}

/** The schema a data file declares in its "$schema" key (relative path → file name). */
export const declaredSchema = (data) => (typeof data?.$schema === 'string' ? data.$schema.split('/').pop() : null)

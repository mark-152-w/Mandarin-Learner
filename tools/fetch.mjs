// Download the pinned sources into tools/raw/ (gitignored): `npm run data:fetch`.
// GitHub files come from the pinned commit; files without a commit (CC-CEDICT, Tatoeba, kaikki) are dated exports,
// recorded with their size, date and sha256 in tools/raw/manifest.json (and copied into tools/reports/sources.md
// by ingest). Uses curl, which honours the environment's proxy. The Wiktextract dump (1.2 GB) is streamed through a
// filter that keeps only entries with a Shanghainese reading.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const RAW = 'tools/raw'
const sources = JSON.parse(readFileSync('tools/sources.json', 'utf8'))
const force = process.argv.includes('--force')
const manifest = existsSync(join(RAW, 'manifest.json')) ? JSON.parse(readFileSync(join(RAW, 'manifest.json'), 'utf8')) : {}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

function download(url, out) {
  mkdirSync(dirname(out), { recursive: true })
  execFileSync('curl', ['-sSfL', '--retry', '4', '--retry-delay', '3', '-o', out, url], { stdio: 'inherit' })
}

/** Stream the kaikki dump and keep lines with a Northern Wu / Shanghai sound. */
async function streamWu(url, out) {
  mkdirSync(dirname(out), { recursive: true })
  const curl = spawn('curl', ['-sSfL', '--retry', '4', url], { stdio: ['ignore', 'pipe', 'inherit'] })
  const w = createWriteStream(out)
  let kept = 0
  let seen = 0
  for await (const line of createInterface({ input: curl.stdout, crlfDelay: Infinity })) {
    seen++
    if (!line.includes('"Wu"') || !line.includes('Shanghai')) continue
    const e = JSON.parse(line)
    const sounds = (e.sounds ?? []).filter((s) => s.tags?.includes('Wu') && (s.tags.includes('Shanghai') || s.tags.includes('Northern')) && (s.zh_pron || s.ipa))
    if (!sounds.length) continue
    w.write(JSON.stringify({ word: e.word, pos: e.pos, sounds, glosses: (e.senses ?? []).flatMap((s) => s.glosses ?? []).slice(0, 3) }) + '\n')
    kept++
  }
  await new Promise((r) => w.end(r))
  console.log(`  ${seen} entries read, ${kept} with Shanghainese readings`)
}

for (const [key, src] of Object.entries(sources)) {
  for (const [rel, tmpl] of Object.entries(src.files ?? {})) {
    const url = tmpl.replace('{commit}', src.commit ?? '')
    const out = join(RAW, rel)
    if (existsSync(out) && !force) continue
    console.log(`${key}: ${url}`)
    download(url, out)
    if (out.endsWith('.bz2')) execFileSync('bunzip2', ['-kf', out])
    if (out.endsWith('.gz')) execFileSync('gunzip', ['-kf', out])
    manifest[rel] = { url, commit: src.commit, fetched: new Date().toISOString().slice(0, 10), bytes: statSync(out).size, sha256: sha256(out) }
  }
  for (const [rel, url] of Object.entries(src.stream ?? {})) {
    const out = join(RAW, rel)
    if (existsSync(out) && !force) continue
    console.log(`${key}: streaming ${url}`)
    await streamWu(url, out)
    manifest[rel] = { url, fetched: new Date().toISOString().slice(0, 10), bytes: statSync(out).size, sha256: sha256(out), filtered: 'Northern Wu / Shanghai sounds only' }
  }
}
writeFileSync(join(RAW, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('fetch: done')

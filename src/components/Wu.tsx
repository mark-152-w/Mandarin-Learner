// Shanghainese text: characters with their Wugniu, the tone contour of each sandhi domain, and the phrase's
// recording if a native speaker has made one. There is no Shanghainese speech synthesis: without a recording the
// phrase says so, and is never read out by a Mandarin voice.
import { useEffect, useState } from 'react'
import { isHan } from '../lib/pinyin'
import { CITATION, parseWugniu, sandhiContour, TONE_NAME, WU_TONES, type WuDomain } from '../lib/wugniu'
import { loadRecordings, loadWuPhrases, recordingUrl, type Recording, type WuPhrase } from '../lib/wu'
import { Md } from './Md'
import { Zh } from './Zh'
import { Icon } from './ui'

/** Characters over their syllables (one per Han character when the counts agree), tone numbers as superscripts. */
export function WuText({ wu, rom, showRom = true, className = '' }: { wu: string; rom?: string; showRom?: boolean; className?: string }) {
  const doms = rom ? parseWugniu(rom) : []
  const syl = doms.flatMap((d) => d.syllables.map((s, i) => ({ s: s.s, tone: i === 0 ? d.tone : null })))
  const chars = [...wu]
  const han = chars.filter(isHan).length
  if (!showRom || !rom || han !== syl.length)
    return (
      <span lang="wuu-Hans" className={`zh ${className}`}>
        {wu}
        {showRom && rom ? <span className="mt-1 block text-base">{<WuRom rom={rom} />}</span> : null}
      </span>
    )
  let k = 0
  return (
    <span lang="wuu-Hans" className={`zh ${className}`}>
      {chars.map((ch, i) => {
        if (!isHan(ch)) return <span key={i}>{ch}</span>
        const s = syl[k++]!
        return (
          <ruby key={i}>
            {ch}
            <rt className="wu-rom">
              {s.tone !== null ? <sup>{s.tone}</sup> : null}
              {s.s}
            </rt>
          </ruby>
        )
      })}
    </span>
  )
}

/** Wugniu on one line: each domain's syllables hyphenated, the domain's tone as a superscript before it. */
export function WuRom({ rom, className = '' }: { rom: string; className?: string }) {
  return (
    <span lang="wuu-Latn" className={`wu-rom ${className}`}>
      {parseWugniu(rom).map((d, i) => (
        <span key={i}>
          {i ? ' ' : ''}
          {d.tone !== null ? <sup>{d.tone}</sup> : null}
          {d.syllables.map((x) => x.s).join('-')}
        </span>
      ))}
    </span>
  )
}

const pitchY = (p: number, h: number) => h - 2 - ((p - 1) / 4) * (h - 4)

/** One domain's contour: the left-prominent sandhi pattern its first syllable's tone gives (Xu & Tang 1988). */
function DomainContour({ d, w = 26, h = 28 }: { d: WuDomain; w?: number; h?: number }) {
  const c = sandhiContour(d.tone, d.syllables.length)
  if (!c) return <svg width={w * d.syllables.length} height={h} aria-hidden="true" />
  const pts = c.flatMap((v, i) => {
    const digits = [...v].map(Number)
    const x0 = i * w + 3
    const x1 = (i + 1) * w - 3
    return digits.length === 1 ? [[x0, pitchY(digits[0]!, h)], [x1, pitchY(digits[0]!, h)]] : digits.map((p, j) => [x0 + ((x1 - x0) * j) / (digits.length - 1), pitchY(p, h)])
  })
  return (
    <svg width={w * d.syllables.length} height={h} aria-hidden="true" className="overflow-visible">
      <line x1="0" x2={w * d.syllables.length} y1={h - 1} y2={h - 1} className="stroke-line" strokeWidth="1" />
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * How the phrase is said: per domain, the sandhi contour drawn and its pitch numbers, with each syllable's own
 * (citation) tone beneath when the notation gives it.
 */
export function WuContour({ rom }: { rom: string }) {
  const doms = parseWugniu(rom)
  const label = doms
    .map((d) => {
      const c = sandhiContour(d.tone, d.syllables.length)
      return `${d.syllables.map((s) => s.s).join('-')}: ${c ? c.join(' ') : 'no tone of its own'}`
    })
    .join('; ')
  return (
    <figure className="flex flex-wrap items-end justify-center gap-3" aria-label={`Pitch: ${label}`}>
      {doms.map((d, i) => {
        const c = sandhiContour(d.tone, d.syllables.length)
        return (
          <div key={i} className="text-center">
            <DomainContour d={d} />
            <p className="text-xs tabular-nums text-ink-soft">{c ? c.join(' ') : '·'}</p>
            {d.syllables.length > 1 && (
              <p className="text-[0.65rem] tabular-nums text-ink-soft" title="each syllable's own tone">
                {d.syllables.map((s) => (s.t ? CITATION[s.t] : '·')).join(' ')}
              </p>
            )}
          </div>
        )
      })}
    </figure>
  )
}

/** Play the phrase's recording, or say there isn't one yet. */
export function WuAudio({ id }: { id?: string }) {
  const [rec, setRec] = useState<Recording | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    void loadRecordings().then((m) => alive && setRec((id && m[id]) || null))
    return () => {
      alive = false
    }
  }, [id])
  if (rec === undefined) return null
  if (!rec)
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs text-ink-soft" title="No native-speaker recording of this phrase yet. No synthetic voice speaks Shanghainese, so none is faked.">
        no recording yet
      </span>
    )
  return (
    <button type="button" className="rounded-full p-2 hover:bg-paper" aria-label="Play the recording" onClick={() => void new Audio(recordingUrl(rec)).play()}>
      <Icon name="sound" className="h-6 w-6" />
    </button>
  )
}

/** A phrase on its own: characters and Wugniu, contour, recording, meaning, the Mandarin it corresponds to. */
export function WuPhraseCard({ p, compact = false }: { p: WuPhrase; compact?: boolean }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className={compact ? 'text-2xl' : 'text-3xl'}>
          <WuText wu={p.wu} rom={p.rom} />
        </span>
        <WuAudio id={p.id} />
        {p.review && (
          <span className="rounded-full border border-gold px-2 py-0.5 text-xs" title={(p.why ?? []).map((x) => x.text).join('; ')}>
            not yet checked by a native speaker
          </span>
        )}
      </div>
      {p.rom && !compact && <WuContour rom={p.rom} />}
      <p className="text-ink-soft">
        {p.en}
        {p.mandarin?.py ? (
          <>
            {' · Mandarin '}
            <Zh py={p.mandarin.py}>{p.mandarin.zh}</Zh>
          </>
        ) : null}
      </p>
      {p.note && <Md text={p.note} className="text-sm" />}
    </div>
  )
}

/** Phrases by id, as article examples or lesson cards. */
export function WuPhraseList({ ids, compact }: { ids: string[]; compact?: boolean }) {
  const [all, setAll] = useState<WuPhrase[] | null>(null)
  useEffect(() => {
    let alive = true
    void loadWuPhrases().then((x) => alive && setAll(x))
    return () => {
      alive = false
    }
  }, [])
  if (!all) return null
  const byId = new Map(all.map((x) => [x.id, x]))
  return (
    <ul className="space-y-3">
      {ids.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : [])).map((p) => (
        <li key={p.id}>
          <WuPhraseCard p={p} compact={compact} />
        </li>
      ))}
    </ul>
  )
}

/** The five citation tones (Xu & Tang 1988), each drawn. */
export function WuTonesPanel() {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {WU_TONES.map((t) => (
        <li key={t} className="flex items-center gap-3">
          <DomainContour d={{ tone: t, syllables: [{ s: '', t }] }} w={40} />
          <span>
            <b>{t}</b> · {CITATION[t]} · {TONE_NAME[t]}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Left-prominent sandhi, 2–4 syllables per starting tone (Xu & Tang 1988, p. 24). */
export function WuSandhiPanel() {
  return (
    <div className="overflow-x-auto" role="region" aria-label="Sandhi patterns" tabIndex={0}>
      <table className="w-full text-center text-sm">
        <thead>
          <tr>
            <th className="px-2 py-1 text-left">First tone</th>
            {[2, 3, 4].map((n) => (
              <th key={n} className="px-2 py-1">
                {n} syllables
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WU_TONES.map((t) => (
            <tr key={t}>
              <th className="px-2 py-1 text-left font-normal">
                {t} ({CITATION[t]})
              </th>
              {[2, 3, 4].map((n) => (
                <td key={n} className="px-2 py-1">
                  <DomainContour d={{ tone: t, syllables: Array.from({ length: n }, () => ({ s: '', t: null })) }} w={20} h={22} />
                  <div className="tabular-nums text-ink-soft">{sandhiContour(t, n)!.join(' ')}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

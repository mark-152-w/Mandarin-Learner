// Renders an article: sections with markdown-lite, a pattern box, a table, examples, and generated panels.
import { WuPhraseList, WuSandhiPanel, WuTonesPanel } from './Wu'
import { useEffect, useState } from 'react'
import type { Article as A } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { speak } from '../audio/tts'
import { loadRadicals, SYLLABLE_EXAMPLES, type Radical } from '../lib/lexicon'
import { numToMark } from '../lib/pinyin'
import { CONTRASTS } from '../engine/drills'
import { Md, renderInline } from './Md'
import { Zh } from './Zh'
import { ToneContour, TONE_LABEL } from './ToneContour'
import { StrokeAnimation } from './Strokes'
import { Card, Icon } from './ui'

function TonesPanel() {
  const s = useSettings()
  // ma in all five tones, as the dictionary's one-character words say them
  const ma = ['ma1', 'ma2', 'ma3', 'ma4', 'ma5'].filter((k) => SYLLABLE_EXAMPLES[k])
  return (
    <div className="grid grid-cols-5 gap-2">
      {ma.map((k) => {
        const t = Number(k.slice(-1))
        return (
          <button key={k} type="button" onClick={() => speak(SYLLABLE_EXAMPLES[k]!, { rate: s.ttsRate * 0.8, voice: s.ttsVoice })} className="flex flex-col items-center rounded-lg border border-line bg-paper p-2 hover:border-red" aria-label={`Play ${numToMark(k)}, ${TONE_LABEL[t]}`}>
            <ToneContour tone={t} size={34} />
            <span className={`text-lg tone-${t}`}>{numToMark(k)}</span>
            <span className="zh text-xl">{SYLLABLE_EXAMPLES[k]}</span>
          </button>
        )
      })}
    </div>
  )
}

function StrokesPanel() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {['一', '十', '人', '大', '口', '小'].map((c) => (
        <StrokeAnimation key={c} char={c} size={88} />
      ))}
    </div>
  )
}

function RadicalsPanel() {
  const [rs, setRs] = useState<Radical[]>([])
  useEffect(() => void loadRadicals().then(setRs), [])
  return (
    <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
      {rs.slice(0, 24).map((r) => (
        <li key={r.r} className="flex items-baseline gap-2">
          <span className="zh w-8 text-center text-2xl">{r.r}</span>
          <span className="min-w-0 flex-1">
            {r.def.split(';')[0]} <span className="zh text-ink-soft">{r.examples.slice(0, 4).join(' ')}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function ContrastsPanel() {
  const s = useSettings()
  const pairs: [string, string][] = []
  for (const key of Object.keys(CONTRASTS)) {
    const found = Object.keys(SYLLABLE_EXAMPLES).find((num) => {
      const p = CONTRASTS[key]!.partner(num.slice(0, -1))
      return p && SYLLABLE_EXAMPLES[`${p}${num.slice(-1)}`]
    })
    if (found) pairs.push([found, `${CONTRASTS[key]!.partner(found.slice(0, -1))}${found.slice(-1)}`])
  }
  return (
    <ul className="space-y-1">
      {pairs.map(([a, b]) => (
        <li key={a} className="flex items-center gap-3">
          {[a, b].map((k) => (
            <button key={k} type="button" onClick={() => speak(SYLLABLE_EXAMPLES[k]!, { rate: s.ttsRate * 0.8, voice: s.ttsVoice })} className="flex min-h-11 items-center gap-2 rounded-lg border border-line bg-paper px-3 hover:border-red" aria-label={`Play ${numToMark(k)}`}>
              <Icon name="speaker" className="h-4 w-4 text-red" />
              <span className="text-lg">{numToMark(k)}</span>
              <span className="zh text-lg">{SYLLABLE_EXAMPLES[k]}</span>
            </button>
          ))}
        </li>
      ))}
    </ul>
  )
}

const PANELS = { tones: TonesPanel, strokes: StrokesPanel, radicals: RadicalsPanel, contrasts: ContrastsPanel, 'wu-tones': WuTonesPanel, 'wu-sandhi': WuSandhiPanel }

export function ArticleView({ a }: { a: A }) {
  const s = useSettings()
  return (
    <article className="space-y-4">
      <header className="space-y-1">
        <h1 className="font-kai text-3xl">
          {a.zh && a.py ? (
            <>
              <Zh py={a.py} ruby="always">{a.zh}</Zh> <span className="text-ink-soft">·</span>{' '}
            </>
          ) : null}
          {a.title}
        </h1>
        <Md text={a.summary} className="text-lg" />
      </header>
      {a.sections.map((sec, i) => {
        const Panel = sec.show ? PANELS[sec.show] : null
        return (
          <Card key={i} className="space-y-3">
            <h2 className="font-kai text-2xl">{sec.heading}</h2>
            <Md text={sec.body} />
            {sec.pattern && <p className="rounded-md border-l-4 border-red bg-paper px-3 py-2 font-bold">{sec.pattern}</p>}
            {sec.table && (
              <div className="overflow-x-auto" role="region" aria-label={`${sec.heading}: table`} tabIndex={0}>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      {sec.table[0]!.map((h, j) => (
                        <th key={j} className="border-b border-line px-2 py-1 font-bold">
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sec.table.slice(1).map((row, j) => (
                      <tr key={j}>
                        {row.map((c, k) => (
                          <td key={k} className="border-b border-line/50 px-2 py-1 text-base">
                            {renderInline(c)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {sec.examples && (
              <ul className="space-y-2">
                {sec.examples.map((ex, j) => (
                  <li key={j} className="flex gap-2">
                    <button type="button" onClick={() => speak(ex.zh, { rate: s.ttsRate, voice: s.ttsVoice })} className="mt-1 h-8 w-8 shrink-0 text-red" aria-label={`Play ${ex.zh}`}>
                      <Icon name="speaker" className="h-5 w-5" />
                    </button>
                    <div>
                      <Zh py={ex.py} ruby="always" className="text-xl">{ex.zh}</Zh>
                      <p className="text-sm text-ink-soft">
                        {ex.en}
                        {ex.note && <> · {renderInline(ex.note)}</>}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {sec.phrases && <WuPhraseList ids={sec.phrases} />}
            {Panel && <Panel />}
          </Card>
        )
      })}
    </article>
  )
}

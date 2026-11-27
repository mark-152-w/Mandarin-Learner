// A new word's introduction card in a lesson: the characters, pinyin, sound, meaning, parts, strokes and an example.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Sentence, Word } from '../types/content.gen'
import type { HanChar } from '../lib/lexicon'
import { useSettings } from '../db/settings'
import { speak } from '../audio/tts'
import { componentsOf, senses } from '../engine/generators'
import { StrokeAnimation } from './Strokes'
import { SentenceText } from './ExampleList'
import { Py, Zh } from './Zh'
import { Card, Icon } from './ui'

export function WordIntro({ w, chars, example, voice }: { w: Word; chars: Map<string, HanChar>; example?: Sentence; voice: boolean }) {
  const settings = useSettings()
  const [strokes, setStrokes] = useState(false)
  const play = () => speak(w.hanzi, { rate: settings.ttsRate, voice: settings.ttsVoice })
  const cs = [...w.hanzi].map((c) => chars.get(c)).filter((c): c is HanChar => !!c)
  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-3">
        <Link to={`/word/${encodeURIComponent(w.id)}`} className="font-kai text-5xl leading-none hover:text-red">
          <Zh>{w.hanzi}</Zh>
        </Link>
        <div className="min-w-0 flex-1">
          <Py className="text-xl">{w.pinyin}</Py>
          <p className="text-ink-soft">{senses(w)}</p>
        </div>
        {voice && (
          <button type="button" onClick={play} className="rounded-full p-2 hover:bg-paper" aria-label={`Play ${w.hanzi}`}>
            <Icon name="sound" className="h-6 w-6" />
          </button>
        )}
      </div>
      {cs.some((c) => componentsOf(c).length || c.etym?.hint) && (
        <ul className="space-y-1 text-sm">
          {cs.map((c) => (
            <li key={c.c}>
              <span className="zh text-base">{c.c}</span>
              {componentsOf(c).length ? <span className="text-ink-soft"> = {componentsOf(c).join(' + ')}</span> : null}
              {c.etym?.hint ? <span className="text-ink-soft"> · {c.etym.hint}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {example && (
        <div className="text-lg">
          <SentenceText s={example} highlight={w.id} link={false} />
          <p className="text-sm text-ink-soft">{example.en[0]}</p>
        </div>
      )}
      <button type="button" className="text-sm text-red underline" onClick={() => setStrokes((s) => !s)} aria-expanded={strokes}>
        {strokes ? 'Hide the strokes' : 'Show the strokes'}
      </button>
      {strokes && (
        <div className="flex flex-wrap gap-2">
          {cs.map((c) => (
            <StrokeAnimation key={c.c} char={c.c} size={112} label={`Stroke order of ${c.c}`} />
          ))}
        </div>
      )}
    </Card>
  )
}

import { useState } from 'react'
import type { Sentence, Word } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { speak } from '../audio/tts'
import { gloss } from '../engine/generators'
import type { HanChar } from '../lib/lexicon'
import { markRescued, setHook } from '../srs/leech'
import { ExampleList } from './ExampleList'
import { Zh } from './Zh'
import { Button, Card, Icon } from './ui'

export interface Rescue {
  w: Word
  lapses: number
  hook: string
  example?: Sentence
  /** Words the learner mixes this one up with. */
  partners: Word[]
  /** Its characters' data: components and etymology hints for building a hook. */
  chars: HanChar[]
}

/** Before a review: one screen per leech, asking for a memory hook. Saving or skipping both count as offered. */
export function LeechRescue({ rescues, onDone }: { rescues: Rescue[]; onDone: () => void }) {
  const settings = useSettings()
  const [i, setI] = useState(0)
  const [text, setText] = useState(rescues[0]?.hook ?? '')
  const r = rescues[i]!

  const advance = async (save: boolean) => {
    if (save) await setHook(r.w.id, text)
    await markRescued(r.w.id, r.lapses)
    if (i + 1 >= rescues.length) return onDone()
    setI(i + 1)
    setText(rescues[i + 1]!.hook)
  }

  return (
    <Card className="mx-auto max-w-xl space-y-4" lattice>
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-ink-soft">
          Word rescue{rescues.length > 1 ? ` · ${i + 1} of ${rescues.length}` : ''}
        </p>
        <h1 className="font-kai text-3xl">This word keeps slipping</h1>
        <p className="text-ink-soft">
          You've forgotten it {r.lapses} times after learning it. More of the same drilling won't fix that. A hook of your own will: it comes back
          whenever you miss the word.
        </p>
      </div>
      <div>
        <button type="button" onClick={() => speak(r.w.hanzi, { rate: settings.ttsRate, voice: settings.ttsVoice })} className="flex items-center gap-3" aria-label="Play">
          <Zh py={r.w.pinyin} ruby="always" className="font-kai text-5xl">{r.w.hanzi}</Zh>
          <Icon name="speaker" className="h-6 w-6 text-red" />
        </button>
        <p className="mt-1 text-lg">{r.w.meanings.slice(0, 4).join('; ')}</p>
      </div>
      {r.chars.some((c) => c.etym?.hint || c.decomp) && (
        <ul className="space-y-1 text-sm">
          {r.chars.map((c) => (
            <li key={c.c}>
              <span className="zh text-lg">{c.c}</span> {c.def && <span className="text-ink-soft">({c.def.split(';')[0]})</span>}
              {c.etym?.hint && <span>: {c.etym.hint}</span>}
            </li>
          ))}
        </ul>
      )}
      {r.example && <ExampleList sentences={[r.example]} lex={r.w.id} />}
      {r.partners.length > 0 && (
        <p className="text-sm">
          You also mix it up with{' '}
          {r.partners.map((p, k) => (
            <span key={p.id}>
              {k ? ', ' : ''}
              <Zh className="font-bold">{p.hanzi}</Zh> {p.pinyin} ({gloss(p)})
            </span>
          ))}
          .
        </p>
      )}
      <div className="space-y-1">
        <label htmlFor="hook" className="font-bold">
          Your memory hook
        </label>
        <textarea
          id="hook"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          className="w-full rounded-lg border-2 border-line bg-paper px-3 py-2 focus:border-red focus:outline-none"
          placeholder="A story from its parts, a sound-alike, a picture…"
        />
        <details className="text-sm text-ink-soft">
          <summary className="cursor-pointer">How to make a hook that sticks</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Build a little story from the character's parts (above): what each one means, and what they do together.</li>
            <li>For the sound, find an English word that sounds like the syllable, and act out the tone: up for the second, a dip for the third.</li>
            <li>Make the picture strange, vivid and personal: those stick better than sensible ones.</li>
            <li>Words you mix up: give each its own picture, so they stop sharing one.</li>
          </ul>
        </details>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => advance(true)} disabled={!text.trim()} className="flex-1">
          Save hook
        </Button>
        <Button variant="secondary" onClick={() => advance(false)}>
          Not now
        </Button>
      </div>
    </Card>
  )
}

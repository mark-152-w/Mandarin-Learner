// The look-up sheet for a tapped word in the reader: characters, pinyin, meaning, sound, and a way into the deck.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Word } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { speak } from '../audio/tts'
import { levelLabel } from '../lib/lexicon'
import { addWord, inDeck } from '../srs/deck'
import { senses } from '../engine/generators'
import { Py, Zh } from './Zh'
import { Button, Icon } from './ui'

export interface Lookup {
  t: string
  py?: string
  /** The HSK word, when it is one. */
  word?: Word
  /** A contextual or dictionary gloss (words outside HSK, names). */
  gloss?: string
  name?: boolean
}

export function WordSheet({ l, onClose, voice }: { l: Lookup; onClose: () => void; voice: boolean }) {
  const s = useSettings()
  const [deck, setDeck] = useState<boolean | null>(null)
  useEffect(() => {
    if (l.word) void inDeck(l.word.id).then(setDeck)
  }, [l.word])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const meaning = l.name ? 'a name' : l.gloss ?? (l.word ? senses(l.word) : '')
  return (
    <div role="dialog" aria-label={`${l.t}: ${meaning}`} className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl rounded-t-2xl border-2 border-b-0 border-line bg-paper-2 p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <span className="font-kai text-5xl leading-none">
          <Zh>{l.t}</Zh>
        </span>
        <div className="min-w-0 flex-1">
          {l.py && <Py className="text-xl">{l.py}</Py>}
          <p>{meaning}</p>
          <p className="text-xs text-ink-soft">{l.word ? levelLabel(l.word.level) : l.name ? '' : 'outside HSK (CC-CEDICT)'}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-paper" aria-label="Close">
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {voice && (
          <Button variant="secondary" onClick={() => speak(l.t, { rate: s.ttsRate, voice: s.ttsVoice })}>
            <Icon name="speaker" className="mr-1 inline h-4 w-4" /> Listen
          </Button>
        )}
        {l.word && (
          <Link to={`/word/${encodeURIComponent(l.word.id)}`}>
            <Button variant="secondary">Word page</Button>
          </Link>
        )}
        {l.word && deck === false && (
          <Button
            onClick={() => {
              void addWord(l.word!.id, Date.now(), voice).then(() => setDeck(true))
            }}
          >
            Add to review
          </Button>
        )}
        {l.word && deck && <span className="self-center text-sm text-ink-soft">In your deck</span>}
      </div>
    </div>
  )
}

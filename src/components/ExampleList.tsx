// Example sentences: tap a word to open it, the speaker to hear the sentence. The highlighted word is the one the
// list is about. Pinyin follows the ruby setting (`ruby` overrides it).
import { Link } from 'react-router-dom'
import type { Sentence } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { speak } from '../audio/tts'
import { isHan } from '../lib/pinyin'
import { Zh, type RubyMode } from './Zh'
import { Icon } from './ui'

/** A sentence as linked words, each with its own pinyin. */
export function SentenceText({ s, highlight, ruby, link = true }: { s: Sentence; highlight?: string; ruby?: RubyMode; link?: boolean }) {
  const syl = s.py.split(' ')
  const parts: React.ReactNode[] = []
  let pos = 0
  let k = 0
  for (const [a, b, id] of s.w) {
    if (a > pos) parts.push(<span key={`p${pos}`}>{s.zh.slice(pos, a)}</span>)
    const text = s.zh.slice(a, b)
    const n = [...text].filter(isHan).length
    const py = syl.slice(k, k + n).join(' ')
    k += n
    const zh = <Zh py={py} ruby={ruby} className={id === highlight ? 'text-red' : ''}>{text}</Zh>
    parts.push(link && !/^[A-Z]/.test(py) ? <Link key={a} to={`/word/${encodeURIComponent(id)}`} className="rounded hover:bg-paper-2">{zh}</Link> : <span key={a}>{zh}</span>)
    pos = b
  }
  if (pos < s.zh.length) parts.push(<span key="end">{s.zh.slice(pos)}</span>)
  return <span className="zh">{parts}</span>
}

export function ExampleList({ sentences, lex, ruby }: { sentences: Sentence[]; lex?: string; ruby?: RubyMode }) {
  const st = useSettings()
  if (!sentences.length) return null
  return (
    <ul className="space-y-3">
      {sentences.map((s) => (
        <li key={s.id} className="flex gap-2">
          <button type="button" onClick={() => speak(s.zh, { rate: st.ttsRate, voice: st.ttsVoice })} className="-mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-red" aria-label="Play the sentence">
            <Icon name="speaker" className="h-5 w-5" />
          </button>
          <div>
            <p className="text-xl leading-loose">
              <SentenceText s={s} highlight={lex} ruby={ruby} />
            </p>
            <p className="text-sm text-ink-soft">
              {s.en[0]}{' '}
              <a href={`https://tatoeba.org/en/sentences/show/${s.id.slice(2)}`} className="underline decoration-dotted" target="_blank" rel="noreferrer">
                Tatoeba
              </a>
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

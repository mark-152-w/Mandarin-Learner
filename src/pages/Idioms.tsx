// 成语 and sayings: browse the hand-written idioms with their stories and examples, listen, and practise them
// (meaning questions and "complete the idiom"). Practice runs as session kind `idioms`; every right answer carries
// the 'chengyu' tag, which the reward service counts in `idiomsCorrect`.
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ExerciseItem } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { speak, useMandarinVoices } from '../audio/tts'
import { idiomSession, makeBank } from '../engine/idioms'
import { loadIdioms, type Idiom } from '../lib/content'
import { learnerLevel } from '../lib/learner'
import { levelLabel, loadChars, loadIdiomWords, type HanChar } from '../lib/lexicon'
import { stripTones } from '../lib/pinyin'
import { mulberry32 } from '../lib/rng'
import { SessionRunner } from '../components/SessionRunner'
import { Md } from '../components/Md'
import { Zh } from '../components/Zh'
import { Button, Card, Icon, Seal } from '../components/ui'

const KINDS: { id: Idiom['kind']; zh: string; py: string; en: string }[] = [
  { id: 'chengyu', zh: '成语', py: 'chéng yǔ', en: 'Set phrases' },
  { id: 'saying', zh: '俗语', py: 'sú yǔ', en: 'Sayings' },
  { id: 'xiehouyu', zh: '歇后语', py: 'xiē hòu yǔ', en: 'Two-part sayings' },
]

function IdiomCard({ x, open, onToggle }: { x: Idiom; open: boolean; onToggle: () => void }) {
  const settings = useSettings()
  const { voices } = useMandarinVoices()
  const say = (text: string) => speak(text, { rate: settings.ttsRate, voice: settings.ttsVoice })
  return (
    <Card className="space-y-2">
      <div className="flex items-start gap-2">
        <button type="button" onClick={onToggle} aria-expanded={open} data-idiom={x.zh} className="min-w-0 flex-1 text-left">
          <Zh py={x.py} ruby="always" className="font-kai text-2xl leading-loose">
            {x.zh}
          </Zh>
          <span className="block font-bold">{x.meaning}</span>
        </button>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-ink-soft">{levelLabel(x.level)}</span>
          {voices.length > 0 && (
            <button type="button" onClick={() => say(x.zh)} aria-label={`Listen to ${x.zh}`} className="flex h-11 w-11 items-center justify-center text-ink-soft hover:text-red">
              <Icon name="speaker" className="h-5 w-5" />
            </button>
          )}
        </span>
      </div>
      {open && (
        <div className="space-y-3 border-t border-line pt-3">
          {x.literal && <p className="text-sm italic text-ink-soft">Literally: {x.literal}</p>}
          {x.story && (
            <div className="space-y-1">
              <h3 className="font-kai text-lg">The story{x.source ? <span className="text-sm font-normal text-ink-soft"> · from <span lang="zh-CN" className="zh">{x.source}</span></span> : null}</h3>
              <Md text={x.story} className="text-sm leading-relaxed" />
            </div>
          )}
          {!x.story && x.source && (
            <p className="text-sm text-ink-soft">
              From <span lang="zh-CN" className="zh">{x.source}</span>
            </p>
          )}
          {x.note && <Md text={x.note} className="text-sm text-ink-soft" />}
          <ul className="space-y-2">
            {x.examples.map((e, i) => (
              <li key={i} className="flex gap-2 border-l-4 border-line pl-2">
                <div className="min-w-0 flex-1">
                  <Zh py={e.py} className="text-lg leading-loose">
                    {e.zh}
                  </Zh>
                  <span className="block text-sm text-ink-soft">{e.en}</span>
                </div>
                {voices.length > 0 && (
                  <button type="button" onClick={() => say(e.zh)} aria-label="Play the sentence" className="flex h-11 w-11 shrink-0 items-center justify-center text-red">
                    <Icon name="speaker" className="h-5 w-5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

export function IdiomsPage() {
  const [all, setAll] = useState<Idiom[]>([])
  const [kind, setKind] = useState<Idiom['kind'] | null>(null)
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => void loadIdioms().then(setAll), [])
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((x) => (!kind || x.kind === kind) && (!needle || x.zh.includes(needle) || stripTones(x.py).toLowerCase().replace(/\s+/g, '').includes(needle.replace(/\s+/g, '')) || x.meaning.toLowerCase().includes(needle)))
  }, [all, kind, q])
  return (
    <div className="space-y-4">
      <Card lattice className="space-y-3">
        <div className="flex items-center gap-3">
          <Seal text="成语" size="md" />
          <h1 className="font-kai text-3xl">Idioms and sayings</h1>
        </div>
        <p className="text-ink-soft">
          {all.length} well-known 成语, sayings and two-part sayings, with what they mean, what they say word for word, and (for the 成语) the story they come from.
          Practice also draws on the idioms in the HSK word list.
        </p>
        <Link to="/idioms/practice" className="block">
          <Button className="w-full">Practise 10 idioms</Button>
        </Link>
      </Card>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setKind(null)} aria-pressed={!kind} className={`min-h-11 rounded-full border-2 px-4 py-1 text-sm ${!kind ? 'border-red bg-red text-paper' : 'border-line'}`}>
          All
        </button>
        {KINDS.filter((k) => all.some((x) => x.kind === k.id)).map((k) => (
          <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id} className={`min-h-11 rounded-full border-2 px-4 py-1 text-sm ${kind === k.id ? 'border-red bg-red text-paper' : 'border-line'}`}>
            <Zh py={k.py} ruby="never">{k.zh}</Zh> · {k.en}
          </button>
        ))}
      </div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by characters, pinyin or English"
        aria-label="Search"
        className="w-full rounded-lg border-2 border-line bg-paper px-3 py-2 focus:border-red focus:outline-none"
      />
      <div className="space-y-3">
        {shown.map((x) => (
          <IdiomCard key={x.id} x={x} open={openId === x.id} onToggle={() => setOpenId((o) => (o === x.id ? null : x.id))} />
        ))}
        {!shown.length && all.length > 0 && <p className="text-center text-ink-soft">Nothing matches.</p>}
      </div>
    </div>
  )
}

export function IdiomsPractice() {
  const nav = useNavigate()
  const [round, setRound] = useState(0)
  const [items, setItems] = useState<ExerciseItem[] | null>(null)
  useEffect(() => {
    let alive = true
    void (async () => {
      const [hand, words, level] = await Promise.all([loadIdioms(), loadIdiomWords(), learnerLevel()])
      // character data only sharpens the wrong options (look-alikes); the session works without it
      const chars: Map<string, HanChar> | undefined = await loadChars().catch(() => undefined)
      const built = idiomSession(makeBank(hand, words), mulberry32(Date.now() + round), level, 10, chars)
      if (alive) setItems(built)
    })()
    return () => {
      alive = false
    }
  }, [round])
  if (!items) return <p className="py-12 text-center text-ink-soft">Loading…</p>
  if (!items.length) return <p className="py-12 text-center text-ink-soft">Nothing to practise here yet.</p>
  return <SessionRunner key={round} items={items} words={new Map()} kind="idioms" onDone={() => nav('/idioms')} onAgain={() => { setItems(null); setRound((r) => r + 1) }} doneLabel="Idioms" />
}

// Write a word's characters from memory, one after another (from its page's "Write it").
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { ExerciseItem, Word } from '../types/content.gen'
import { loadIndex, loadLevel, type HskLevel } from '../lib/lexicon'
import { writeItem } from '../engine/generators'
import { SessionRunner } from '../components/SessionRunner'

export default function Write() {
  const { id: raw = '' } = useParams()
  const id = decodeURIComponent(raw)
  const nav = useNavigate()
  const [built, setBuilt] = useState<{ items: ExerciseItem[]; words: Map<string, Word> } | null>(null)
  useEffect(() => {
    void (async () => {
      const row = (await loadIndex()).find((r) => r[0] === id)
      const w = row && (await loadLevel(row[3] as HskLevel)).find((x) => x.id === id)
      if (!w) return setBuilt({ items: [], words: new Map() })
      const items = w.chars.flatMap((_, i) => {
        const it = writeItem(w, i)
        return it ? [{ ...it, id: `write:${w.id}:${i}` }] : []
      })
      setBuilt({ items, words: new Map([[w.id, w]]) })
    })()
  }, [id])
  if (!built) return <p className="py-12 text-center text-ink-soft">Loading…</p>
  if (!built.items.length) return <p className="py-12 text-center">Nothing to write for {id}.</p>
  return <SessionRunner items={built.items} words={built.words} kind="write" onDone={() => nav(`/word/${encodeURIComponent(id)}`)} doneLabel="Back to the word" />
}

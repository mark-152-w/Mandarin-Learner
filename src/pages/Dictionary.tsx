// Search all 10,969 HSK words by characters, pinyin (tones optional) or English.
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { levelLabel, loadIndex, type IndexRow } from '../lib/lexicon'
import { search } from '../lib/search'
import { toMarked } from '../lib/pinyin'
import { Py, Zh } from '../components/Zh'
import { Card } from '../components/ui'

export default function Dictionary() {
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<IndexRow[] | null>(null)
  const q = params.get('q') ?? ''
  useEffect(() => void loadIndex().then(setRows), [])
  const results = useMemo(() => (rows ? search(rows, q) : []), [rows, q])
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Dictionary</h1>
      <input
        type="search"
        value={q}
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
        placeholder="汉字, pinyin (xue sheng, xue2sheng) or English"
        aria-label="Search"
        autoFocus
        className="w-full rounded-lg border-2 border-line bg-paper px-4 py-3 text-xl outline-none focus:border-red"
      />
      {!rows && <p className="text-ink-soft">Loading the word list…</p>}
      {rows && !q && (
        <p className="text-sm text-ink-soft">
          {rows.length.toLocaleString('en')} words from HSK 1 to HSK 7–9. Type characters (any Chinese keyboard), pinyin with or without tones, or an
          English word.
        </p>
      )}
      {rows && q && !results.length && <p className="text-ink-soft">Nothing found for “{q}”.</p>}
      <ul className="space-y-2">
        {results.map((r) => (
          <li key={r[0]}>
            <Link to={`/word/${encodeURIComponent(r[0])}`} className="block">
              <Card className="flex items-baseline gap-3 py-3 transition hover:border-red">
                <Zh className="font-kai text-3xl">{r[0]}</Zh>
                <Py className="text-lg">{toMarked(r[1])}</Py>
                <span className="min-w-0 flex-1 truncate">{r[2]}</span>
                <span className="shrink-0 text-xs text-ink-soft">{levelLabel(r[3])}</span>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

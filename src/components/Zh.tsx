// Chinese text with pinyin ruby and tone colours, following the settings. Pinyin must come from the data (a word's
// reading, a sentence's checked pinyin): this component only displays it.
import { useState } from 'react'
import { useSettings, type Settings } from '../db/settings'
import { isHan, syllablesOf, toneOf } from '../lib/pinyin'
import { useAutoRuby } from '../lib/rubyLevel'

export type RubyMode = Settings['ruby']

/** Pair each Han character with its syllable; null when the counts don't line up (then pinyin shows as one line). */
export function alignRuby(zh: string, py: string): { ch: string; py?: string }[] | null {
  const chars = [...zh]
  const syl = syllablesOf(py.replace(/[，。！？、；：,.!?;:"“”‘’（）()…—]/g, ' '))
  const han = chars.filter(isHan).length
  if (han !== syl.length) return null
  let k = 0
  return chars.map((ch) => (isHan(ch) ? { ch, py: syl[k++] } : { ch }))
}

const toneClass = (syl: string | undefined, on: boolean) => (on && syl ? `tone-${toneOf(syl)}` : '')

/** Pinyin with a colour per tone (the marks carry the tone; the colour is a second cue). */
export function Py({ children, className = '' }: { children: string; className?: string }) {
  const { toneColors } = useSettings()
  return (
    <span className={`py ${className}`} lang="zh-Latn-pinyin">
      {syllablesOf(children).map((s, i) => (
        <span key={i} className={toneClass(s, toneColors)}>
          {i ? ' ' : ''}
          {s}
        </span>
      ))}
    </span>
  )
}

interface ZhProps {
  children: string
  /** The checked pinyin of `children`. Without it, no ruby is drawn. */
  py?: string
  /** Overrides the ruby setting (e.g. the Word page always shows pinyin). 'auto' is resolved by the caller's level. */
  ruby?: RubyMode
  /** Whether the learner already knows this text (for the "new words only" setting). */
  known?: boolean
  className?: string
}

export function Zh({ children, py, ruby, known, className = '' }: ZhProps) {
  const s = useSettings()
  const auto = useAutoRuby()
  const chosen = ruby ?? s.ruby
  const mode = chosen === 'auto' ? auto : chosen
  const [revealed, setRevealed] = useState(false)
  const show = !!py && (mode === 'always' || (mode === 'new' && !known) || (mode === 'tap' && revealed))
  const pairs = py ? alignRuby(children, py) : null
  const colorHanzi = s.toneColors && s.toneColorHanzi
  const body =
    show && pairs ? (
      pairs.map((p, i) =>
        p.py ? (
          <ruby key={i} className={colorHanzi ? toneClass(p.py, true) : ''}>
            {p.ch}
            <rt className={toneClass(p.py, s.toneColors)}>{p.py}</rt>
          </ruby>
        ) : (
          <span key={i}>{p.ch}</span>
        ),
      )
    ) : show && py ? (
      <ruby>
        {children}
        <rt>{py}</rt>
      </ruby>
    ) : colorHanzi && pairs ? (
      pairs.map((p, i) => (
        <span key={i} className={toneClass(p.py, true)}>
          {p.ch}
        </span>
      ))
    ) : (
      children
    )
  if (mode === 'tap' && py && !revealed)
    return (
      <button type="button" lang="zh-CN" className={`zh ${className} cursor-help`} onClick={() => setRevealed(true)} aria-label={`${children}, show pinyin`}>
        {body}
      </button>
    )
  return (
    <span lang="zh-CN" className={`zh ${className}`}>
      {body}
    </span>
  )
}

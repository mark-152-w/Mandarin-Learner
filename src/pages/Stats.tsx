// Stats: how much you've practised, when, and what's going well or badly. Everything comes from the per-day
// totals and the learner model; nothing here awards anything.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { db, type Day, type Mastery } from '../db/db'
import { useProfile, useStats } from '../hooks/live'
import { calendar, toneAccuracy, toneConfusions, totals, topErrors, weakTags, weeklyXp, WEAK_MIN_ATTEMPTS, type CalendarCell } from '../lib/statsData'
import tagsJson from '../data/tags.json'
import { dayKey } from '../rewards/streak'
import errorsJson from '../data/errors.json'
import { Card } from '../components/ui'
import { ForgettingCurve } from '../components/ForgettingCurve'
import { FEATURES } from '../features'
import { State } from '../srs/fsrs'
import { curveReport, fitStrength, MIN_OBSERVATIONS, observations, type CurveReport } from '../srs/memory'

const ERROR_LABEL = new Map(errorsJson.items.map((e) => [e.id, e.label]))
const TAG_LABEL = new Map(tagsJson.items.map((t) => [t.id, t.label]))
const tagLabel = (tag: string) => TAG_LABEL.get(tag) ?? tag
const TONE_NAME = ['', 'First tone ˉ', 'Second tone ˊ', 'Third tone ˇ', 'Fourth tone ˋ', 'Neutral tone']
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en', { day: 'numeric', month: 'short' })
const LEVEL_OPACITY = [0, 0.25, 0.45, 0.7, 1]

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <Card className="text-center">
      <div className="text-2xl font-bold tabular-nums text-ink">{value}</div>
      <div className="text-xs text-ink-soft">{label}</div>
    </Card>
  )
}

function ActivityCalendar({ cols }: { cols: CalendarCell[][] }) {
  const [hover, setHover] = useState<CalendarCell | null>(null)
  const lastDay = cols.flat().filter((c) => !c.future).at(-1)?.day
  const describe = (c: CalendarCell) => `${fmtDay(c.day)}: ${c.answers ? `${c.answers} answers, ${c.minutes} min` : 'no practice'}`
  return (
    <Card>
      <h2 className="font-kai text-xl">Activity</h2>
      <p className="h-5 text-sm text-ink-soft" aria-live="polite">
        {hover ? describe(hover) : 'Tap or hover a day.'}
      </p>
      <div
        className="mt-2 flex justify-center gap-[2px] overflow-x-auto"
        role="group"
        aria-label={`Practice over the last ${cols.length} weeks`}
        onKeyDown={(e) => {
          // one tab stop for the whole grid: arrows move between days (up/down = a day, left/right = a week)
          const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key]
          if (!step) return
          const days = cols.flat().filter((c) => !c.future)
          const at = days.findIndex((c) => c.day === (e.target as HTMLElement).dataset.day)
          const to = days[Math.max(0, Math.min(days.length - 1, at + step))]
          if (at < 0 || !to) return
          e.preventDefault()
          setHover(to)
          ;(e.currentTarget.querySelector(`[data-day="${to.day}"]`) as HTMLElement | null)?.focus()
        }}
      >
        {cols.map((col, w) => (
          <div key={w} className="flex flex-col gap-[2px]">
            {col.map((c) => (
              <button
                key={c.day}
                type="button"
                data-dense
                data-day={c.day}
                tabIndex={(hover?.day ?? lastDay) === c.day ? 0 : -1}
                disabled={c.future}
                onMouseEnter={() => setHover(c)}
                onFocus={() => setHover(c)}
                onClick={() => setHover(c)}
                aria-label={describe(c)}
                className={`h-3.5 w-3.5 rounded-[3px] ${c.future ? 'opacity-0' : c.level ? 'bg-red' : 'bg-line/60'} ${hover?.day === c.day ? 'ring-2 ring-ink' : ''}`}
                style={c.level ? { opacity: LEVEL_OPACITY[c.level] } : undefined}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-xs text-ink-soft" aria-hidden="true">
        Less
        {LEVEL_OPACITY.map((o, i) => (
          <span key={i} className={`h-3 w-3 rounded-[3px] ${i ? 'bg-red' : 'bg-line/60'}`} style={i ? { opacity: o } : undefined} />
        ))}
        More
      </div>
    </Card>
  )
}

function WeeklyXp({ weeks }: { weeks: { week: string; xp: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...weeks.map((w) => w.xp))
  const H = 120
  const bw = 100 / weeks.length
  const shown = hover ?? weeks.length - 1
  return (
    <Card>
      <h2 className="font-kai text-xl">XP per week</h2>
      <p className="h-5 text-sm text-ink-soft" aria-live="polite">
        Week of {fmtDay(weeks[shown]!.week)}: <b className="text-ink">{weeks[shown]!.xp.toLocaleString('en')} XP</b>
      </p>
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="mt-2 h-32 w-full" role="img" aria-label={`XP per week for the last ${weeks.length} weeks`}>
        <line x1="0" x2="100" y1={H - 0.5} y2={H - 0.5} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {weeks.map((w, i) => {
          const h = (w.xp / max) * (H - 6)
          return (
            <g key={w.week} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              {w.xp > 0 && <rect x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={h} rx="1.5" fill="var(--red)" opacity={i === shown ? 1 : 0.55} />}
            </g>
          )
        })}
      </svg>
      <div className="flex justify-between text-xs text-ink-soft">
        <span>{fmtDay(weeks[0]!.week)}</span>
        <span>this week</span>
      </div>
    </Card>
  )
}

/** The learner's forgetting curve, fitted to their own reviews (src/srs/memory.ts). */
function MemoryCard() {
  const [report, setReport] = useState<CurveReport | null>(null)
  useEffect(() => {
    void (async () => {
      const [logs, cards] = await Promise.all([db.reviews.toArray(), db.srs.where('state').equals(State.Review).toArray()])
      const obs = observations(logs)
      setReport(curveReport(obs, cards.map((c) => c.stability), fitStrength(obs)))
    })()
  }, [])
  if (!report) return null
  const enough = report.n >= MIN_OBSERVATIONS
  const pctOff = Math.round(Math.abs(report.k - 1) * 100)
  return (
    <Card>
      <h2 className="font-kai text-xl">Your forgetting curve</h2>
      {enough ? (
        <>
          <p className="text-sm">
            {pctOff < 5
              ? 'Words you know fade about as fast as the scheduler assumes for an average learner, so your reviews keep their standard spacing.'
              : report.k > 1
                ? `Words you know last about ${pctOff}% longer than the scheduler assumes for an average learner, so your reviews are spaced further apart.`
                : `Words you know fade about ${pctOff}% sooner than the scheduler assumes for an average learner, so your reviews come back sooner.`}{' '}
            <span className="text-ink-soft">From {report.n.toLocaleString('en')} reviews of words you'd learned; it updates after every review session.</span>
          </p>
          <div className="mt-2">
            <ForgettingCurve report={report} />
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm text-ink-soft">
          After {MIN_OBSERVATIONS} reviews of words you've already learned (you have {report.n}), this fits a forgetting curve to your own memory, and
          your review schedule adjusts to it.
        </p>
      )}
    </Card>
  )
}

export default function Stats() {
  const profile = useProfile()
  const stats = useStats()
  const [data, setData] = useState<{ days: Day[]; mastery: Mastery[] } | null>(null)
  useEffect(() => {
    void (async () => {
      // one lex: or char: row per word or character ever practised: skip those, only tag/tone/err rows are shown
      const [days, mastery] = await Promise.all([db.days.toArray(), db.mastery.where('kind').anyOf('tag', 'tone', 'err').toArray()])
      setData({ days, mastery })
    })()
  }, [])
  if (!data) return <p className="py-12 text-center text-ink-soft">Counting…</p>
  const today = dayKey(Date.now())
  const t = totals(data.days)
  const tones = toneAccuracy(data.mastery)
  const mixups = toneConfusions(stats)
  const weak = weakTags(data.mastery).slice(0, 5)
  const errors = topErrors(data.mastery)
  const hours = Math.floor(t.minutes / 60)

  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Your stats</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Tile value={hours ? `${hours} h ${t.minutes % 60} min` : `${t.minutes} min`} label="practised" />
        <Tile value={t.answers.toLocaleString('en')} label="answers" />
        <Tile value={`${Math.round(t.accuracy * 100)}%`} label="accuracy" />
        <Tile value={`${profile.streak.longest}`} label="longest streak (days)" />
        <Tile value={(stats.knownWords ?? 0).toLocaleString('en')} label="words known" />
      </div>

      <ActivityCalendar cols={calendar(data.days, today)} />
      <WeeklyXp weeks={weeklyXp(data.days, today)} />
      {FEATURES.has('vocab') && <MemoryCard />}

      <Card>
        <h2 className="font-kai text-xl">Accuracy by tone</h2>
        <p className="text-sm text-ink-soft">From every tone you've heard or chosen.</p>
        <table className="mt-2 w-full text-sm">
          <tbody>
            {tones.map((c) => {
              const acc = c.attempts ? c.correct / c.attempts : 0
              return (
                <tr key={c.tone}>
                  <th scope="row" className={`w-36 py-1 text-left font-normal tone-${c.tone}`}>
                    {TONE_NAME[c.tone]}
                  </th>
                  <td className="py-1">
                    <div className="ink-track h-2.5">{c.attempts > 0 && <div className="ink-fill h-full bg-ink" style={{ width: `${acc * 100}%` }} />}</div>
                  </td>
                  <td className="w-24 py-1 text-right tabular-nums">{c.attempts ? `${Math.round(acc * 100)}% of ${c.attempts}` : 'none yet'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {mixups.length > 0 && (
          <p className="mt-2 text-sm">
            Most often confused:{' '}
            {mixups.map((x, i) => (
              <span key={i}>
                {i ? ', ' : ''}
                tone {x.expected} heard as {x.given} ({x.count}×)
              </span>
            ))}
            .
          </p>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-kai text-xl">Weakest topics</h2>
          {weak.length ? (
            <ul className="mt-2 space-y-1">
              {weak.map((m) => (
                <li key={m.key}>
                  <Link to={`/drill/tag/${m.key.slice(4)}`} className="flex justify-between gap-2 rounded px-1 hover:bg-paper">
                    <span>{tagLabel(m.key.slice(4))}</span>
                    <span className="tabular-nums text-ink-soft">{Math.round(m.score * 100)}%</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">Not enough answers yet: a topic shows up here after {WEAK_MIN_ATTEMPTS} of them.</p>
          )}
        </Card>
        <Card>
          <h2 className="font-kai text-xl">Most common mistakes</h2>
          {errors.length ? (
            <ul className="mt-2 space-y-1">
              {errors.map((e) => (
                <li key={e.id} className="flex justify-between gap-2 px-1">
                  <span>{ERROR_LABEL.get(e.id) ?? e.id}</span>
                  <span className="tabular-nums text-ink-soft">{e.count}×</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">No mistakes recorded yet.</p>
          )}
        </Card>
      </div>
    </div>
  )
}

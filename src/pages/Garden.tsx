// /garden: the 园林 garden. One scene, drawn from the feature levels: the pond widens, koi multiply, the bridge
// lengthens, the pavilion gains a roof tier, bamboo and plum blossom thicken, lanterns appear one by one. Below it,
// each feature with what feeds it and how far it has to grow.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { countKnownWords } from '../srs/deck'
import { bumpStatsExternal } from '../rewards/service'
import { FEATURES_GARDEN, gardenRank, gardenState, MAX_LEVEL, type FeatureState } from '../engine/garden'
import { Zh } from '../components/Zh'
import { Bar, Card } from '../components/ui'

function useMetrics(): Record<string, number> | undefined {
  return useLiveQuery(async () => {
    const stats = ((await db.kv.get('stats'))?.value as Record<string, number>) ?? {}
    return { ...stats, knownWords: Math.max(stats.knownWords ?? 0, await countKnownWords()) }
  }, [])
}

const lv = (s: FeatureState[], id: string) => s.find((x) => x.feature.id === id)?.level ?? 0

/** The scene: 360 × 240, each feature drawn at its level (level 0: not there yet). */
function Scene({ s }: { s: FeatureState[] }) {
  const pond = lv(s, 'pond')
  const koi = lv(s, 'koi')
  const bridge = lv(s, 'bridge')
  const pavilion = lv(s, 'pavilion')
  const rockery = lv(s, 'rockery')
  const bamboo = lv(s, 'bamboo')
  const plum = lv(s, 'plum')
  const moon = lv(s, 'moongate')
  const lanterns = lv(s, 'lanterns')
  const boat = lv(s, 'boat')
  const rx = 60 + pond * 18
  return (
    <svg viewBox="0 0 360 240" className="w-full rounded-xl border-2 border-line" role="img" aria-label="Your garden">
      <rect width="360" height="240" fill="var(--color-paper-2)" />
      {/* the white wall with its grey tiles, and the moon gate */}
      <rect x="0" y="40" width="360" height="70" fill="#f4efe6" />
      <path d="M0 40 L360 40 L360 32 L0 32 Z" fill="#5a5a5a" />
      {moon > 0 && (
        <g>
          <circle cx="300" cy="82" r="24" fill="#3d7a52" opacity="0.5" />
          <circle cx="300" cy="82" r="24" fill="none" stroke="#5a5a5a" strokeWidth={2 + moon} />
        </g>
      )}
      {/* bamboo along the wall */}
      {Array.from({ length: bamboo * 2 }, (_, i) => (
        <g key={i}>
          <line x1={12 + i * 9} y1="110" x2={14 + i * 9} y2={46 - (i % 3) * 6} stroke="#3d7a52" strokeWidth="3" />
          <path d={`M${14 + i * 9} ${60 - (i % 3) * 4} l10 -6 M${13 + i * 9} ${74} l-9 -5`} stroke="#3d7a52" strokeWidth="2" />
        </g>
      ))}
      {/* the plum tree */}
      {plum > 0 && (
        <g>
          <path d="M240 110 C238 90 250 80 246 64 M246 80 C256 74 262 66 270 64 M244 92 C234 86 228 80 222 74" stroke="#3a2a20" strokeWidth="3" fill="none" strokeLinecap="round" />
          {Array.from({ length: plum * 4 }, (_, i) => (
            <circle key={i} cx={222 + ((i * 13) % 50)} cy={62 + ((i * 7) % 22)} r="3" fill="#e06a8a" />
          ))}
        </g>
      )}
      {/* the ground */}
      <rect x="0" y="110" width="360" height="130" fill="#d9cfb8" />
      {/* the pond and its koi */}
      {pond > 0 && <ellipse cx="180" cy="180" rx={rx} ry={24 + pond * 5} fill="#2a5d8f" opacity="0.75" />}
      {pond > 0 &&
        Array.from({ length: koi * 2 }, (_, i) => {
          const x = 180 + Math.cos(i * 2.4) * (rx - 20)
          const y = 180 + Math.sin(i * 2.4) * 16
          return <path key={i} d={`M${x} ${y} q6 -4 12 0 q-6 4 -12 0 Z M${x} ${y} l-5 -3 l1 3 l-1 3 Z`} fill={i % 3 ? '#e8742a' : '#f4efe6'} />
        })}
      {/* the zigzag bridge across the pond */}
      {bridge > 0 && pond > 0 && (
        <path d={Array.from({ length: bridge + 1 }, (_, i) => `${i ? 'L' : 'M'}${180 - rx + 10 + (i * (2 * rx - 20)) / bridge} ${i % 2 ? 172 : 188}`).join(' ')} stroke="#8b5a2b" strokeWidth="5" fill="none" strokeLinejoin="round" />
      )}
      {/* the stone boat */}
      {boat > 0 && pond > 0 && (
        <g transform={`translate(${180 + rx - 60} 182)`}>
          <path d="M0 0 L44 0 L38 10 L6 10 Z" fill="#9a958c" stroke="#5a5a5a" />
          {boat > 1 && <path d="M10 0 L10 -10 L34 -10 L34 0 M6 -10 L22 -18 L38 -10" fill="none" stroke="#5a5a5a" strokeWidth="2" />}
        </g>
      )}
      {/* the rockery */}
      {Array.from({ length: rockery }, (_, i) => (
        <path key={i} d={`M${30 + i * 10} 150 q8 -${16 + i * 6} 18 -${4 + i * 3} q6 ${8 + i * 2} 2 ${20 + i * 3} Z`} fill="#9a958c" stroke="#5a5a5a" />
      ))}
      {/* the pavilion: more roof tiers with more levels */}
      {pavilion > 0 && (
        <g transform="translate(300 128)">
          <rect x="-24" y="10" width="4" height="26" fill="#8b2a22" />
          <rect x="20" y="10" width="4" height="26" fill="#8b2a22" />
          {Array.from({ length: Math.min(3, Math.ceil(pavilion / 2)) }, (_, t) => (
            <path key={t} d={`M-34 ${10 - t * 12} Q0 ${-6 - t * 12} 34 ${10 - t * 12} L28 ${14 - t * 12} L-28 ${14 - t * 12} Z`} fill="#3a3a3a" />
          ))}
          <rect x="-30" y="36" width="60" height="4" fill="#9a958c" />
        </g>
      )}
      {/* lanterns along the eaves */}
      {Array.from({ length: lanterns }, (_, i) => (
        <g key={i}>
          <line x1={120 + i * 22} y1="40" x2={120 + i * 22} y2="50" stroke="#3a2a20" />
          <ellipse cx={120 + i * 22} cy="56" rx="5" ry="7" fill="#c8382e" />
        </g>
      ))}
      {s.every((x) => x.level === 0) && (
        <text x="180" y="200" textAnchor="middle" fontSize="13" fill="var(--color-ink-soft)">
          An empty plot: learn, and the garden grows.
        </text>
      )}
    </svg>
  )
}

export default function Garden() {
  const metrics = useMetrics()
  const s = metrics ? gardenState(metrics) : null
  const total = s ? s.reduce((n, x) => n + x.level, 0) : 0
  // the gardener achievement reads the total
  useEffect(() => {
    if (s) void bumpStatsExternal({}, { gardenLevels: total })
  }, [total]) // oxlint-disable-line react-hooks/exhaustive-deps
  if (!s) return <p className="py-12 text-center text-ink-soft">Walking through the garden…</p>
  const rank = gardenRank(total)
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">
        <Zh py="yuán lín">园林</Zh> <span className="text-ink-soft">· Your garden</span>
      </h1>
      <Scene s={s} />
      <Card className="space-y-1">
        <p className="text-lg">
          <Zh py={rank.py} className="font-kai text-2xl">
            {rank.zh}
          </Zh>{' '}
          <span className="text-ink-soft">· {rank.en}</span>
        </p>
        <p className="text-sm text-ink-soft">
          {total} of {FEATURES_GARDEN.length * MAX_LEVEL} levels. Each feature grows with one part of your learning.
        </p>
      </Card>
      <ul className="grid gap-3 sm:grid-cols-2">
        {s.map(({ feature: f, value, level, next }) => (
          <li key={f.id}>
            <Link to={f.to} className="block">
              <Card className="h-full space-y-1 transition hover:border-red">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-kai text-xl">
                    <Zh py={f.py}>{f.zh}</Zh> <span className="text-base text-ink-soft">· {f.en}</span>
                  </h2>
                  <span className="text-sm font-bold">
                    {level}/{MAX_LEVEL}
                  </span>
                </div>
                <p className="text-sm text-ink-soft">
                  {value.toLocaleString('en')} {f.label}
                  {next !== undefined ? ` · ${next.toLocaleString('en')} for the next level` : ' · fully grown'}
                </p>
                <Bar value={next !== undefined ? value / next : 1} label={`${f.en}: growth`} />
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

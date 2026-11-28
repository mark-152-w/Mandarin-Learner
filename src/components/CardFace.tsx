// A collectible card: the app's own SVG art, drawn from each card's data. The zodiac ring marks the animal's place in
// the cycle; a solar term shows the sun at its real ecliptic longitude; old Shanghai buildings are simple
// silhouettes; the novels and idioms are seals. The frame's colour is the rarity.
import { Link } from 'react-router-dom'
import { cardById, type CardMeta } from '../lib/cards'
import { Zh } from './Zh'

const FRAME: Record<string, string> = { common: '#8a7f70', rare: '#2a5d8f', epic: '#6d3b7a', legendary: '#c99a2e' }
export const RARITY_LABEL: Record<string, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' }

const polar = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.cos(((deg - 90) * Math.PI) / 180), cy + r * Math.sin(((deg - 90) * Math.PI) / 180)] as const

/** Old Shanghai silhouettes, each a few shapes on a 100 × 60 baseline. */
function Building({ shape, ink }: { shape?: string; ink: string }) {
  const g = { fill: ink }
  switch (shape) {
    case 'clock':
      return <g {...g}><rect x="30" y="30" width="40" height="30" /><rect x="42" y="8" width="16" height="24" /><circle cx="50" cy="18" r="5" fill="#fbf7ee" /><path d="M42 8 L50 0 L58 8 Z" /></g>
    case 'pyramid':
      return <g {...g}><rect x="22" y="26" width="56" height="34" /><path d="M38 26 L50 6 L62 26 Z" fill="#3d7a52" /></g>
    case 'bridge':
      return <g fill="none" stroke={ink} strokeWidth="3"><path d="M5 50 L95 50" /><path d="M10 50 Q30 22 50 50 Q70 22 90 50" /><path d="M20 50 L30 34 M40 50 L36 40 M60 50 L64 40 M80 50 L70 34" /></g>
    case 'pavilion':
      return <g {...g}><path d="M18 30 Q50 12 82 30 L74 30 L74 34 L26 34 L26 30 Z" /><rect x="30" y="34" width="4" height="22" /><rect x="66" y="34" width="4" height="22" /><rect x="20" y="56" width="60" height="4" /></g>
    case 'temple':
      return <g {...g}><path d="M10 26 Q50 8 90 26 Z" /><rect x="20" y="26" width="60" height="34" /><rect x="44" y="40" width="12" height="20" fill="#fbf7ee" /></g>
    case 'gate':
      return <g {...g}><rect x="20" y="16" width="60" height="44" /><path d="M36 60 L36 36 Q50 26 64 36 L64 60 Z" fill="#fbf7ee" /><path d="M16 16 L84 16 L78 8 L22 8 Z" /></g>
    case 'pagoda':
      return <g {...g}><path d="M30 20 L70 20 L62 14 L38 14 Z M26 34 L74 34 L66 26 L34 26 Z M22 50 L78 50 L70 40 L30 40 Z" /><rect x="40" y="50" width="20" height="10" /><rect x="48" y="2" width="4" height="12" /></g>
    default: // the Bund: a row of buildings
      return <g {...g}><rect x="4" y="30" width="16" height="30" /><rect x="22" y="22" width="14" height="38" /><rect x="38" y="12" width="12" height="48" /><path d="M38 12 L44 4 L50 12 Z" /><rect x="52" y="26" width="18" height="34" /><rect x="72" y="18" width="12" height="42" /><rect x="86" y="32" width="10" height="28" /></g>
  }
}

function Art({ c, kind }: { c: CardMeta; kind: string }) {
  const bg = `hsl(${c.art.hue} 45% 88%)`
  const ink = '#1a1412'
  if (kind === 'zodiac')
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <rect width="100" height="100" fill={bg} />
        <circle cx="50" cy="50" r="40" fill="none" stroke={ink} strokeWidth="1.5" />
        {Array.from({ length: 12 }, (_, i) => {
          const [x, y] = polar(50, 50, 40, i * 30)
          return <circle key={i} cx={x} cy={y} r={i === c.art.n ? 5 : 2} fill={i === c.art.n ? '#b3262a' : ink} />
        })}
        <text x="50" y="64" textAnchor="middle" fontSize="40" className="font-kai" fill={ink}>
          {c.art.icon}
        </text>
      </svg>
    )
  if (kind === 'terms') {
    const [sx, sy] = polar(50, 50, 38, c.art.deg ?? 0)
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <rect width="100" height="100" fill={bg} />
        {/* the ecliptic, 0° (the spring equinox) at the top, with a tick every 15° */}
        <circle cx="50" cy="50" r="38" fill="none" stroke={ink} strokeWidth="1" strokeDasharray="2 2" />
        {Array.from({ length: 24 }, (_, i) => {
          const [x1, y1] = polar(50, 50, 35, i * 15)
          const [x2, y2] = polar(50, 50, 41, i * 15)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={i % 6 === 0 ? 1.5 : 0.6} />
        })}
        <circle cx={sx} cy={sy} r="6" fill="#e8a33a" stroke="#b3262a" strokeWidth="1.5" />
        <text x="50" y="58" textAnchor="middle" fontSize="22" className="font-kai" fill={ink}>
          {c.art.icon}
        </text>
      </svg>
    )
  }
  if (kind === 'shanghai')
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <rect width="100" height="100" fill={`hsl(${c.art.hue} 35% 82%)`} />
        <circle cx="78" cy="22" r="9" fill="#f2d27a" />
        <g transform="translate(0 30)">
          <Building shape={c.art.shape} ink={ink} />
        </g>
        <rect y="90" width="100" height="10" fill="#2a5d8f" opacity="0.5" />
      </svg>
    )
  // novels and idioms: a seal of the key character(s)
  const chars = [...c.art.icon]
  const two = chars.length > 2
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      <rect width="100" height="100" fill={bg} />
      <rect x="18" y="18" width="64" height="64" rx="6" fill="#b3262a" />
      <rect x="22" y="22" width="56" height="56" rx="4" fill="none" stroke="#fbf7ee" strokeWidth="1.5" />
      {two ? (
        // four characters: right column first, top to bottom
        [chars[0], chars[1], chars[2], chars[3]].map((ch, i) => (
          <text key={i} x={i < 2 ? 64 : 36} y={i % 2 ? 72 : 46} textAnchor="middle" fontSize="24" className="font-kai" fill="#fbf7ee">
            {ch}
          </text>
        ))
      ) : (
        <text x="50" y="66" textAnchor="middle" fontSize="44" className="font-kai" fill="#fbf7ee">
          {chars[0]}
        </text>
      )}
    </svg>
  )
}

export function CardFace({ id, owned = true, size = 'md' }: { id: string; owned?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const found = cardById(id)
  if (!found) return null
  const { card: c, set } = found
  const w = size === 'sm' ? 'w-24' : size === 'lg' ? 'w-64' : 'w-36'
  return (
    <div className={`${w} overflow-hidden rounded-xl border-4 bg-paper-2 shadow-md`} style={{ borderColor: owned ? FRAME[c.rarity] : 'var(--color-line)' }}>
      <div className="aspect-square" style={owned ? undefined : { filter: 'grayscale(1) opacity(0.25)' }}>
        <Art c={c} kind={set.kind} />
      </div>
      <div className="px-2 py-1 text-center">
        {owned ? (
          <>
            <p className={size === 'sm' ? 'text-sm' : 'text-lg'}>
              <Zh py={size === 'sm' ? undefined : c.name.py}>{c.name.zh}</Zh>
            </p>
            {size !== 'sm' && <p className="truncate text-xs text-ink-soft">{c.name.en}</p>}
          </>
        ) : (
          <p className="text-sm text-ink-soft">?</p>
        )}
      </div>
    </div>
  )
}

/** A card just won, for summaries. */
export function NewCard({ id }: { id: string }) {
  const found = cardById(id)
  if (!found) return null
  return (
    <Link to={`/card/${id}`} className="mt-3 flex flex-col items-center gap-1">
      <span className="text-sm font-bold text-red">A new card · {RARITY_LABEL[found.card.rarity]}</span>
      <CardFace id={id} size="sm" />
    </Link>
  )
}

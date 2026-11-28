// Boss portraits: symmetric opera-style masks drawn from the boss id, so each gate's guardian is a line of data, not a
// drawing. The colours follow the stage convention loosely (red loyal, black upright, white cunning, blue fierce,
// gold divine); the shapes are this app's own.
const FACES = [
  { face: '#b3262a', ink: '#1a1412', accent: '#f2d27a' }, // red
  { face: '#232021', ink: '#f4efe6', accent: '#c8382e' }, // black
  { face: '#f2ece0', ink: '#1a1412', accent: '#b3262a' }, // white
  { face: '#2a5d8f', ink: '#f4efe6', accent: '#e8b84a' }, // blue
  { face: '#3d7a52', ink: '#1a1412', accent: '#f2d27a' }, // green
  { face: '#c99a2e', ink: '#2a1d0f', accent: '#b3262a' }, // gold
  { face: '#6d3b7a', ink: '#f4efe6', accent: '#e8b84a' }, // purple
]

/** A small deterministic hash of the id (FNV-1a). */
function hash(s: string): number {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}

export function BossArt({ art, hit = false, defeated = false, className = '' }: { art: string; hit?: boolean; defeated?: boolean; className?: string }) {
  const h = hash(art)
  const pick = (n: number, shift: number) => (h >>> shift) % n
  const c = FACES[pick(FACES.length, 0)]!
  const brow = pick(3, 4)
  const eye = pick(3, 7)
  const mark = pick(4, 10)
  const mouth = pick(3, 13)
  const beard = pick(3, 16)
  const crown = pick(3, 19)
  return (
    <svg viewBox="0 0 120 120" className={`${className} ${hit ? 'anim-shake' : ''}`} role="img" aria-label="The boss" style={{ filter: defeated ? 'grayscale(1) opacity(0.55)' : undefined }}>
      {/* headdress */}
      {crown === 1 && <path d="M22 34 L36 10 L48 28 L60 6 L72 28 L84 10 L98 34 Z" fill={c.accent} stroke="#1a1412" strokeWidth="2" />}
      {crown === 2 && (
        <g fill={c.accent} stroke="#1a1412" strokeWidth="2">
          <circle cx="30" cy="22" r="8" />
          <circle cx="90" cy="22" r="8" />
          <path d="M30 30 Q60 4 90 30 Z" />
        </g>
      )}
      {/* the mask */}
      <path d="M60 18 C88 18 100 40 100 62 C100 90 82 110 60 112 C38 110 20 90 20 62 C20 40 32 18 60 18 Z" fill={c.face} stroke="#1a1412" strokeWidth="3" />
      {/* forehead mark */}
      {mark === 0 && <path d="M60 26 L66 40 L60 52 L54 40 Z" fill={c.accent} />}
      {mark === 1 && <circle cx="60" cy="38" r="6" fill={c.accent} />}
      {mark === 2 && <path d="M48 30 Q60 44 72 30" fill="none" stroke={c.accent} strokeWidth="4" strokeLinecap="round" />}
      {mark === 3 && <path d="M60 24 L60 50 M52 32 L68 32" stroke={c.accent} strokeWidth="4" strokeLinecap="round" />}
      {/* brows */}
      <g fill={c.ink}>
        {brow === 0 && <path d="M30 52 Q42 40 54 50 L52 54 Q42 48 32 56 Z M90 52 Q78 40 66 50 L68 54 Q78 48 88 56 Z" />}
        {brow === 1 && <path d="M28 48 L54 54 L52 58 L30 54 Z M92 48 L66 54 L68 58 L90 54 Z" />}
        {brow === 2 && <path d="M30 56 Q36 38 54 52 L50 56 Q38 48 34 58 Z M90 56 Q84 38 66 52 L70 56 Q82 48 86 58 Z" />}
      </g>
      {/* eyes: white almond, ink pupil (closed when defeated) */}
      {[44, 76].map((x) =>
        defeated ? (
          <path key={x} d={`M${x - 9} 64 Q${x} 69 ${x + 9} 64`} stroke={c.ink} strokeWidth="3" fill="none" strokeLinecap="round" />
        ) : (
          <g key={x}>
            <path d={eye === 0 ? `M${x - 11} 64 Q${x} 54 ${x + 11} 64 Q${x} 72 ${x - 11} 64 Z` : eye === 1 ? `M${x - 10} 66 L${x} 56 L${x + 10} 66 Q${x} 72 ${x - 10} 66 Z` : `M${x - 11} 62 Q${x} 58 ${x + 11} 66 Q${x} 72 ${x - 11} 62 Z`} fill="#fbf7ee" stroke={c.ink} strokeWidth="2" />
            <circle cx={x} cy="64" r="3.5" fill="#1a1412" />
          </g>
        ),
      )}
      {/* nose */}
      <path d="M56 70 Q60 82 64 70" fill="none" stroke={c.ink} strokeWidth="2.5" strokeLinecap="round" />
      {/* mouth */}
      {mouth === 0 && <path d="M46 92 Q60 100 74 92" fill="none" stroke={c.ink} strokeWidth="3" strokeLinecap="round" />}
      {mouth === 1 && <path d="M46 90 L74 90 L68 98 L52 98 Z" fill={c.accent} stroke={c.ink} strokeWidth="2" />}
      {mouth === 2 && <path d="M44 94 Q60 84 76 94" fill="none" stroke={c.ink} strokeWidth="3" strokeLinecap="round" />}
      {/* beard */}
      {beard === 1 && <path d="M40 100 Q60 130 80 100 Q72 118 60 118 Q48 118 40 100 Z" fill="#1a1412" />}
      {beard === 2 && <path d="M50 104 L44 120 M60 106 L60 122 M70 104 L76 120" stroke="#1a1412" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  )
}

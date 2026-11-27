// Tone contours drawn as Chao tone letters on a five-level pitch scale: 1 = 55 (high level), 2 = 35 (rising),
// 3 = 214 (dipping; 21 when not final, the half-third tone), 4 = 51 (falling), neutral = a short light dot. The line
// carries the tone, so nothing depends on colour.
const PITCH: Record<number, number[]> = { 1: [5, 5], 2: [3, 5], 3: [2, 1, 4], 4: [5, 1] }
export const TONE_LABEL = ['', 'first tone (high and level)', 'second tone (rising)', 'third tone (low, dipping)', 'fourth tone (falling)', 'neutral tone (light and short)']

export function ToneContour({ tone, size = 28, half = false, className = '' }: { tone: number; size?: number; half?: boolean; className?: string }) {
  const y = (p: number) => 4 + (5 - p) * ((size - 8) / 4)
  const pts = tone === 3 && half ? [2, 1] : PITCH[tone]
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className={`tone-${tone} ${className}`} aria-hidden="true">
      <line x1={size - 3} y1={4} x2={size - 3} y2={size - 4} stroke="currentColor" strokeOpacity={0.25} strokeWidth={1} />
      {pts ? (
        <polyline
          points={pts.map((p, i) => `${4 + (i * (size - 12)) / (pts.length - 1)},${y(p)}`).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <circle cx={size / 2 - 2} cy={y(2.5)} r={2.6} fill="currentColor" />
      )}
    </svg>
  )
}

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

export function Button({
  variant = 'primary',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }) {
  const styles = {
    primary: 'bg-red text-paper hover:brightness-110 disabled:opacity-40',
    secondary: 'border border-line bg-paper-2 text-ink hover:border-red disabled:opacity-40',
    ghost: 'text-ink-soft hover:text-red',
  }[variant]
  return (
    <button
      className={`min-h-11 rounded-lg px-4 py-2 font-bold transition active:scale-[0.98] ${styles} ${className}`}
      {...rest}
    />
  )
}

/** A panel. `lattice` frames it like a window lattice (for featured cards, not every box). */
export function Card({ children, className = '', lattice = false }: { children: ReactNode; className?: string; lattice?: boolean }) {
  return <section className={`${lattice ? 'lattice rounded-md p-5' : 'rounded-xl border border-line p-4'} bg-paper-2 ${className}`}>{children}</section>
}

/** Progress as a brush stroke: the ink spreads to the right with a soft leading edge. */
export function Bar({ value, className = '', color = 'bg-ink', label = 'Progress' }: { value: number; className?: string; color?: string; label?: string }) {
  return (
    <div className={`ink-track h-2.5 overflow-hidden ${className}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`ink-fill h-full ${color} transition-[width] duration-700 ease-out`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

/**
 * 印章: a cinnabar seal. Up to four characters in the classic layout (right column first, top to bottom). `faded`
 * is a locked achievement's outline; `stamp` plays the press animation.
 */
export function Seal({ text = '龙门', size = 'md', faded = false, stamp = false, label }: { text?: string; size?: 'sm' | 'md' | 'lg'; faded?: boolean; stamp?: boolean; label?: string }) {
  const chars = [...text].slice(0, 4)
  const px = { sm: 22, md: 44, lg: 88 }[size]
  // two characters sit side by side reading right to left; three or four fill two columns, right column first
  const cols = chars.length <= 1 ? [chars] : chars.length === 2 ? [[chars[0]!], [chars[1]!]] : [chars.slice(0, 2), chars.slice(2)]
  const n = cols.length
  const rows = Math.max(...cols.map((c) => c.length))
  const cell = 100 / Math.max(n, rows)
  return (
    <svg viewBox="0 0 100 100" width={px} height={px} className={`seal shrink-0 ${stamp ? 'anim-stamp' : ''}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect x="4" y="4" width="92" height="92" rx="9" fill={faded ? 'none' : 'var(--red)'} stroke="var(--red)" strokeWidth={faded ? 3 : 0} strokeDasharray={faded ? '6 5' : undefined} opacity={faded ? 0.5 : 1} />
      {!faded &&
        cols.map((col, ci) =>
          col.map((ch, ri) => (
            <text
              key={`${ci}${ri}`}
              x={100 - (ci + 0.5) * (100 / n)}
              y={(100 - col.length * cell) / 2 + (ri + 0.78) * cell}
              textAnchor="middle"
              fontSize={cell * 0.78}
              fill="var(--paper)"
              className="font-kai"
            >
              {ch}
            </text>
          )),
        )}
    </svg>
  )
}

const reduced = () =>
  document.documentElement.dataset.motion === 'reduce' ||
  (document.documentElement.dataset.motion !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches)

/** Number that rolls up to its new value. */
export function CountUp({ value, duration = 700, format = (n: number) => n.toLocaleString('en') }: { value: number; duration?: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (reduced()) {
      setShown(value)
      from.current = value
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration)
      const eased = 1 - (1 - k) ** 3
      setShown(Math.round(a + (value - a) * eased))
      if (k < 1) raf = requestAnimationFrame(step)
      else from.current = value
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])
  return <span className="tabular-nums">{format(shown)}</span>
}

const PATHS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  play: 'M7 4.5v15l12-7.5z',
  trophy: 'M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M12 12v4M8 20h8M10 16h4v4h-4z',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z',
  flame: 'M12 22c4 0 7-2.8 7-7 0-4-3-6-4-10-2 2-2.5 4-2.5 5.5C11 9 10 7.5 10 5 7 7.5 5 11 5 15c0 4.2 3 7 7 7z',
  snow: 'M12 2v20M4.9 6.5l14.2 11M19.1 6.5L4.9 17.5M9 4l3 2 3-2M9 20l3-2 3 2',
  speaker: 'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M4 12.5l5 5L20 6.5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  cards: 'M7 4h11a1 1 0 0 1 1 1v13M4 7h11a1 1 0 0 1 1 1v12H5a1 1 0 0 1-1-1z',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16M8 7h7M8 11h7',
  table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14',
  path: 'M5 20c0-6 14-6 14-12a4 4 0 0 0-8 0M5 20h.01M19 8h.01',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
}

export function Icon({ name, className = 'h-5 w-5', filled = false }: { name: keyof typeof PATHS | string; className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={filled ? 0 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? 'bg-red' : 'bg-line'}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-paper transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </label>
  )
}

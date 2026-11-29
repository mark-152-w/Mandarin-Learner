import { useState } from 'react'
import { haptic } from '../audio/haptics'
import { sound } from '../audio/sound'
import { SKINS, TIER_NAME, TIERS, type Loot, type Tier } from '../rewards/chest'
import { cardById } from '../lib/cards'
import { xpForLevel } from '../rewards/levels'
import type { SessionEnd } from '../rewards/service'
import { Zh } from './Zh'
import { Seal } from './ui'
import { Bar, Button, Card, CountUp, Icon } from './ui'

/** Copper, silver, jade and gold (the envelopes are red; the box is the tier's colour). */
const TIER_COLOR: Record<Tier, string> = { common: '#9a5b2e', rare: '#7d8792', epic: '#2f7d5d', legendary: '#b8901c' }

function lootText(l: Loot): string {
  switch (l.kind) {
    case 'xp':
      return `+${l.amount} XP`
    case 'freeze':
      return 'Streak freeze ❄'
    case 'boost':
      return `×${l.mult} XP for ${l.minutes} minutes`
    case 'skin': {
      const s = SKINS.find((x) => x.id === l.skin)
      return `New theme: ${s?.en ?? l.skin}`
    }
    case 'card':
      return `New card: ${cardById(l.card)?.card.name.en ?? l.card} 🃏`
  }
}

export function Chest({ tier, loot }: { tier: Tier; loot: Loot[] }) {
  const [open, setOpen] = useState(false)
  const color = TIER_COLOR[tier]
  const doOpen = () => {
    if (open) return
    setOpen(true)
    sound.chest(TIERS.indexOf(tier))
    if (tier === 'epic' || tier === 'legendary') haptic.big()
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <button type="button" onClick={doOpen} className={open ? '' : 'anim-wobble'} aria-label={open ? `${TIER_NAME[tier].en} opened` : `Open the ${TIER_NAME[tier].en.toLowerCase()}`}>
        {tier === 'common' || tier === 'rare' ? (
          // 红包: a red envelope sealed with a copper or silver disc
          <svg viewBox="0 0 100 130" className="h-36 w-28" aria-hidden="true">
            <rect x="8" y="6" width="84" height="118" rx="6" fill="#b3261e" stroke="#5a120e" strokeWidth="2.5" />
            <path d="M8 34 Q50 64 92 34" fill="none" stroke="#5a120e" strokeWidth="2.5" />
            <g style={{ transformOrigin: '50px 8px', transform: open ? 'scaleY(-1)' : 'none', transition: 'transform 0.4s' }}>
              <path d="M8 8 L50 40 L92 8 Z" fill="#c4352b" stroke="#5a120e" strokeWidth="2.5" />
            </g>
            <circle cx="50" cy="48" r="13" fill={color} stroke="#2a1d0f" strokeWidth="2" />
            {open && <circle cx="50" cy="20" r="26" fill="#f4d37a" opacity="0.5" className="anim-pop" />}
            <text x="50" y="98" textAnchor="middle" fontSize="30" fill="#f4d37a" className="font-kai" lang="zh-CN">福</text>
          </svg>
        ) : (
          // 宝箱: a lacquered box in jade or gold
          <svg viewBox="0 0 120 100" className="h-32 w-36" aria-hidden="true">
            <g style={{ transformOrigin: '10px 40px', transform: open ? 'rotate(-28deg) translateY(-6px)' : 'none', transition: 'transform 0.4s' }}>
              <path d="M8 40 L18 22 H102 L112 40 Z" fill={color} stroke="#2a1d0f" strokeWidth="3" />
            </g>
            {open && <circle cx="60" cy="45" r="30" fill="#f6d77a" opacity="0.55" className="anim-pop" />}
            <rect x="10" y="40" width="100" height="52" rx="3" fill={color} stroke="#2a1d0f" strokeWidth="3" />
            <path d="M10 52 H110 M10 80 H110" stroke="#2a1d0f" strokeWidth="1.5" opacity="0.4" />
            <circle cx="60" cy="62" r="9" fill="#b3261e" stroke="#2a1d0f" strokeWidth="2" />
          </svg>
        )}
      </button>
      <p className="font-bold" style={{ color }}>
        <Zh py={TIER_NAME[tier].py}>{TIER_NAME[tier].zh}</Zh> <span className="text-sm font-normal text-ink-soft">· {TIER_NAME[tier].en}</span>
      </p>
      {open ? (
        <ul className="space-y-1 text-center">
          {loot.map((l, i) => (
            <li key={i} className="anim-pop font-bold" style={{ animationDelay: `${i * 120}ms` }}>
              {lootText(l)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">Tap to open</p>
      )}
    </div>
  )
}

export function SessionSummary({ end, onDone, onAgain, doneLabel = 'Home' }: { end: SessionEnd; onDone: () => void; onAgain?: () => void; doneLabel?: string }) {
  const { levelBefore: lb, levelAfter: la } = end
  const toNext = xpForLevel(la.level + 1) - xpForLevel(la.level) - la.into
  const teaser = la.nextRank
    ? `Level ${la.nextRank.minLevel} makes you ${la.nextRank.zh} (${la.nextRank.en}). ${toNext.toLocaleString('en')} XP to level ${la.level + 1}.`
    : `${toNext.toLocaleString('en')} XP to level ${la.level + 1}.`
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-center font-kai text-3xl">
        <Zh py="wán chéng" className="font-kai">完成</Zh> <span className="text-ink-soft">Session complete</span>
      </h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['XP', <CountUp key="x" value={end.xp} />],
          ['Accuracy', <CountUp key="a" value={Math.round(end.accuracy * 100)} format={(n) => `${n}%`} />],
          ['Best combo', <CountUp key="c" value={end.bestCombo} />],
          ['Answered', <CountUp key="n" value={end.answered} />],
        ].map(([label, v]) => (
          <Card key={label as string} className="anim-rise text-center">
            <div className="text-2xl font-bold text-red">{v}</div>
            <div className="text-xs text-ink-soft">{label}</div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex items-baseline justify-between">
          <span>
            Level <b>{la.level}</b> · <Zh py={la.rank.py}>{la.rank.zh}</Zh>
          </span>
          {la.level > lb.level && <span className="anim-pop font-bold text-gold-ink">Level up!</span>}
        </div>
        <Bar value={la.progress} className="mt-2" />
        <p className="mt-2 text-sm text-ink-soft">{teaser}</p>
      </Card>

      <Card className="flex items-center gap-3">
        <Icon name="flame" filled className="h-8 w-8 text-red" />
        <div>
          <div className="font-bold">{end.streak.current}-day streak{end.streak.extended ? ' (+1)' : ''}</div>
          <div className="text-sm text-ink-soft">
            {end.streak.usedFreezes ? `A streak freeze covered ${end.streak.usedFreezes} missed day(s). ` : ''}
            {end.streak.earnedFreeze ? 'You earned a streak freeze for a full week. ' : ''}
            {!end.streak.extended && end.answered < 5 ? 'Answer at least 5 items in a session to count for the streak.' : ''}
          </div>
        </div>
      </Card>

      {end.chest ? (
        <Card className="py-6">
          <Chest tier={end.chest.tier} loot={end.chest.loot} />
        </Card>
      ) : (
        <p className="text-center text-sm text-ink-soft">Answer 8 or more items in a session to earn a red envelope.</p>
      )}

      {end.sets?.map((t) => (
        <Card key={t} className="anim-pop border-gold text-center font-bold">
          Card set complete: {t}! Bonus XP added.
        </Card>
      ))}

      {(end.achievements.length > 0 || end.quests.length > 0) && (
        <Card className="space-y-2">
          {end.achievements.map((a) => (
            <div key={a.id} className="anim-rise flex items-center gap-2">
              <Seal size="sm" />
              <Zh py={a.py} className="font-bold">{a.zh}</Zh>
              <span className="text-sm text-ink-soft">{a.en} · +{a.xp} XP</span>
            </div>
          ))}
          {end.quests.map((q) => (
            <div key={q.id} className="anim-rise flex items-center gap-2">
              <Icon name="check" className="h-5 w-5 text-good" />
              <span>{q.text}</span>
              <span className="text-sm text-ink-soft">+{q.xp} XP</span>
            </div>
          ))}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onDone}>
          {doneLabel}
        </Button>
        {onAgain && <Button onClick={onAgain}>Another session</Button>}
      </div>
    </div>
  )
}

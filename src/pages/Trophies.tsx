import { Link } from 'react-router-dom'
import { FEATURES } from '../features'
import { useNow, useProfile, useStats, useUnlocked } from '../hooks/live'
import { visibleAchievements } from '../rewards/achievements'
import { SKINS } from '../rewards/chest'
import { levelInfo, RANKS, xpForLevel } from '../rewards/levels'
import { activeBoost, saveProfile } from '../rewards/service'
import { Zh } from '../components/Zh'
import { Bar, Button, Card, Icon, Seal } from '../components/ui'

/** A seal holds four characters at most; a longer title keeps its last two (鲤鱼跳龙门 → 龙门). */
const sealText = (zh: string) => ([...zh].length > 4 ? [...zh].slice(-2).join('') : zh)

export default function Trophies() {
  const profile = useProfile()
  const stats = useStats()
  const unlocked = useUnlocked()
  const now = useNow(30000)
  const li = levelInfo(profile.xp)
  const all = visibleAchievements(FEATURES as Set<string>)
  const derived = { ...stats, level: li.level, xp: profile.xp, longestStreak: profile.streak.longest, skins: profile.skins.length }
  const acc = stats.answers ? Math.round((100 * (stats.correct ?? 0)) / stats.answers) : 0
  const boost = activeBoost(profile, now)

  return (
    <div className="space-y-4">
      <Link to="/stats" className="block rounded-xl border-2 border-line bg-paper-2 px-4 py-3 font-bold transition hover:border-red">
        Your stats: activity, accuracy, weakest topics →
      </Link>
      <Card>
        <h2 className="font-kai text-2xl">The examination ladder</h2>
        <p className="text-sm text-ink-soft">The ranks of the imperial examinations (科举), from village candidate to first in the palace exam.</p>
        <ol className="mt-2 space-y-1">
          {RANKS.map((r) => {
            const reached = li.level >= r.minLevel
            const current = li.rank === r
            return (
              <li key={r.zh} className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 ${current ? 'border-2 border-red bg-paper' : reached ? '' : 'text-ink-soft'}`}>
                <span className="flex items-center gap-2">
                  <Seal text={r.zh} size="sm" faded={!reached} />
                  <Zh py={r.py} className="font-kai text-xl">{r.zh}</Zh> <span className="text-sm">{r.en}</span>
                </span>
                <span className="text-sm">
                  level {r.minLevel} · {xpForLevel(r.minLevel).toLocaleString('en')} XP
                </span>
              </li>
            )
          })}
        </ol>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Answers', (stats.answers ?? 0).toLocaleString('en')],
          ['Accuracy', `${acc}%`],
          ['Best combo', stats.bestCombo ?? 0],
          ['Sessions', stats.sessions ?? 0],
        ].map(([k, v]) => (
          <Card key={k as string} className="text-center">
            <div className="text-xl font-bold text-red">{v}</div>
            <div className="text-xs text-ink-soft">{k}</div>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="font-kai text-xl">Inventory</h2>
        <p className="mt-1 flex items-center gap-2">
          <Icon name="snow" className="h-5 w-5 text-red-soft" /> {profile.freezes} streak freeze{profile.freezes === 1 ? '' : 's'} (max 5; one more every 7-day streak)
        </p>
        {boost > 1 && (
          <p className="mt-1 flex items-center gap-2">
            <Icon name="bolt" filled className="h-5 w-5 text-gold-ink" /> ×{boost} XP boost active
          </p>
        )}
        <h3 className="mt-3 font-bold">Themes</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SKINS.map((s) => {
            const owned = profile.skins.includes(s.id)
            const active = profile.skin === s.id
            return (
              <Button
                key={s.id}
                variant={active ? 'primary' : 'secondary'}
                disabled={!owned}
                onClick={() => saveProfile({ ...profile, skin: s.id })}
                className="text-left text-sm"
              >
                <Zh py={s.py}>{s.zh}</Zh>
                <span className="block text-xs font-normal opacity-90">{owned ? s.en : 'Found in chests'}</span>
              </Button>
            )
          })}
        </div>
      </Card>

      <Card>
        <h2 className="font-kai text-xl">
          Achievements <span className="text-base text-ink-soft">{all.filter((a) => unlocked.has(a.id)).length} / {all.length}</span>
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {all.map((a) => {
            const got = unlocked.has(a.id)
            const [cur, target] = a.progress(derived)
            if (a.hidden && !got) {
              return (
                <li key={a.id} className="flex items-center gap-3 rounded-lg border border-dashed border-line p-3 text-ink-soft">
                  <Seal faded />
                  <span>Hidden achievement</span>
                </li>
              )
            }
            return (
              <li key={a.id} className={`flex items-start gap-3 rounded-lg border p-3 ${got ? 'border-red/40 bg-paper' : 'border-line'}`}>
                <Seal text={sealText(a.zh)} faded={!got} label={got ? `Seal: ${a.en}` : undefined} />
                <div className="min-w-0 flex-1">
                  <div>
                    <Zh py={a.py} className="font-bold">{a.zh}</Zh> <span className="text-sm text-ink-soft">· {a.en}</span>
                  </div>
                  <div className="text-sm text-ink-soft">
                    {a.desc} +{a.xp} XP
                  </div>
                  {!got && target > 1 && (
                    <div className="mt-1 flex items-center gap-2">
                      <Bar value={cur / target} className="h-1.5 flex-1" />
                      <span className="text-xs tabular-nums text-ink-soft">
                        {Math.floor(cur)}/{target}
                      </span>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}

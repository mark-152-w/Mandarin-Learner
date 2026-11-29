import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getKV, setKV } from '../db/db'
import { loadPlan, loadVocabulary, type PlanStep, type Vocabulary } from '../lib/plan'
import { FEATURES } from '../features'
import { useSettings } from '../db/settings'
import { useNow, useProfile, useQuests, useStats, useToday } from '../hooks/live'
import { isHappyHour, nextGoal } from '../rewards/goals'
import { levelInfo } from '../rewards/levels'
import { questDef } from '../rewards/quests'
import { activeBoost } from '../rewards/service'
import { dayKey, streakStatus } from '../rewards/streak'
import { Zh } from '../components/Zh'
import { Bar, Button, Card, CountUp, Icon, Seal } from '../components/ui'
import { backupDue, exportAndDownload, snoozeBackup, useBackupState } from '../lib/backupReminder'
import type { Profile } from '../rewards/service'
import { InstallCard } from '../components/OfflineSettings'

const STEP_ICON = { review: 'cards', course: 'path', wu: 'path', tones: 'bolt', weak: 'target' } as const

/** Today's plan: a short checklist that ticks itself off as sessions finish. */
function DailyPlan() {
  const [steps, setSteps] = useState<PlanStep[] | null>(null)
  useEffect(() => void loadPlan(Date.now(), FEATURES).then(setSteps), [])
  if (!steps?.length) return null
  const done = steps.filter((s) => s.done).length
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="font-kai text-2xl">Today's plan</h2>
        <span className="text-sm text-ink-soft">
          {done} / {steps.length}
        </span>
      </div>
      <ol className="mt-2 space-y-1">
        {steps.map((s) => (
          <li key={s.id}>
            <Link to={s.to} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-paper">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-good text-paper' : 'bg-paper text-red'}`}>
                <Icon name={s.done ? 'check' : STEP_ICON[s.id]} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-bold ${s.done ? 'text-ink-soft line-through' : ''}`}>{s.title}</span>
                <span className="block text-sm text-ink-soft">{s.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** "You know N words ≈ X% of the words in everyday example sentences", with a highlight at a new milestone. */
function VocabularyCard() {
  const [v, setV] = useState<Vocabulary | null>(null)
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    void loadVocabulary().then(async (x) => {
      setV(x)
      const seen = await getKV<number>('milestone:seen', 0)
      if (x.milestone > seen) {
        setFresh(seen > 0)
        await setKV('milestone:seen', x.milestone)
      }
    })
  }, [])
  if (!v || !v.known) return null
  return (
    <Card className={fresh ? 'anim-pop border-gold' : ''}>
      {fresh && <p className="text-sm font-bold text-gold-ink">New milestone: {v.milestone.toLocaleString('en')} words!</p>}
      <p>
        You know <b>{v.known.toLocaleString('en')}</b> words: about <b className="text-red">{Math.round(v.coverage * 100)}%</b> of the words in everyday
        example sentences.
      </p>
      {v.nextMilestone && <Bar value={v.known / v.nextMilestone} className="mt-2" color="bg-gold" label="Next vocabulary milestone" />}
      <p className="mt-1 text-xs text-ink-soft">
        Counts words whose cards have matured in review, against Tatoeba sentences made of HSK words.{v.nextMilestone ? ` Next milestone: ${v.nextMilestone.toLocaleString('en')}.` : ''}
      </p>
    </Card>
  )
}

/** Everything lives on this device: every couple of weeks, ask for a backup file. */
function BackupNudge({ profile, sessions, now }: { profile: Profile; sessions: number; now: number }) {
  const state = useBackupState()
  if (!state || !backupDue(state, profile.created, sessions, now)) return null
  const days = state.last ? Math.floor((now - state.last) / 86400000) : null
  return (
    <Card className="space-y-2">
      <h2 className="font-kai text-xl">Back up your progress</h2>
      <p className="text-sm text-ink-soft">
        {days === null ? "You haven't saved a backup yet." : `Your last backup was ${days} days ago.`} Your progress is stored only in this
        browser, so a lost phone or cleared site data would lose it. The backup is one small file you can import on any device.
      </p>
      <div className="flex gap-2">
        <Button onClick={() => void exportAndDownload(Date.now())}>Save a backup</Button>
        <Button variant="secondary" onClick={() => void snoozeBackup(Date.now())}>
          Later
        </Button>
      </div>
    </Card>
  )
}

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

// Stats and trophies always exist; the garden and the cards only when their features ship
const SHORTCUTS = [
  { to: '/garden', label: 'Garden', zh: '园', detail: 'Grows as you learn', feature: 'garden' },
  { to: '/cards', label: 'Cards', zh: '卡', detail: 'Your collection', feature: 'cards' },
  { to: '/stats', label: 'Stats', zh: '记', detail: "How it's going" },
  { to: '/trophies', label: 'Trophies', zh: '印', detail: 'Ranks and seals' },
].filter((t) => !t.feature || FEATURES.has(t.feature))

/** Happy-hour countdown and boost notice: the only part of Home that needs a one-second clock. */
function XpBanners({ profile }: { profile: ReturnType<typeof useProfile> }) {
  const now = useNow(1000)
  const happy = isHappyHour(profile.happyHour, now)
  const boost = activeBoost(profile, now)
  return (
    <>
      {happy && profile.happyHour && (
        <div className="anim-pop flex items-center justify-between rounded-xl bg-gold px-4 py-3 font-bold text-[#2a1d0f]">
          <span>
            <Zh py="liáng chén">良辰</Zh> Happy hour · double XP
          </span>
          <span className="tabular-nums">{mmss(profile.happyHour.until - now)}</span>
        </div>
      )}
      {boost > 1 && !happy && (
        <div className="rounded-xl border-2 border-gold px-4 py-2 text-sm font-bold">
          <Icon name="bolt" filled className="mr-1 inline h-4 w-4 text-gold-ink" />×{boost} XP boost active
        </div>
      )}
    </>
  )
}

export default function Home() {
  const now = useNow(60000)
  const profile = useProfile()
  const stats = useStats()
  const today = useToday()
  const quests = useQuests()
  const settings = useSettings()
  const li = levelInfo(profile.xp)
  const streak = streakStatus(profile.streak, profile.freezes, dayKey(now))
  const xpPerCorrect = stats.correct ? Math.max(3, Math.round(profile.xp / stats.correct)) : 8
  const goal = nextGoal({ xp: profile.xp, xpPerCorrect, quests, streak })
  const minutes = (today?.seconds ?? 0) / 60
  const daily = quests.filter((q) => q.period.startsWith('d:'))
  const weekly = quests.filter((q) => q.period.startsWith('w:'))

  const streakLine = {
    'done-today': 'Done for today. See you tomorrow!',
    'at-risk': 'Practise today to keep it going.',
    protected: 'A streak freeze is covering the missed day(s). Practise today!',
    broken: 'Start a new streak today.',
    none: 'Finish a session to start a streak.',
  }[streak.status]

  return (
    <div className="space-y-4">
      <XpBanners profile={profile} />

      <Card>
        <div className="flex items-center justify-between gap-3">
          <Seal text={li.rank.zh} size="md" />
          <div className="min-w-0 flex-1">
            <div className="font-kai text-3xl">
              <Zh py={li.rank.py} ruby="always">{li.rank.zh}</Zh>
            </div>
            <div className="text-sm text-ink-soft">
              {li.rank.en} · level {li.level}
            </div>
          </div>
          <div className="text-right font-bold text-red">
            <CountUp value={profile.xp} /> XP
          </div>
        </div>
        <Bar value={li.progress} className="mt-3" />
        <p className="mt-3 font-bold text-red">{goal}</p>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <div className="flex items-center gap-2">
            <Icon name="flame" filled className={`h-7 w-7 ${streak.status === 'done-today' ? 'text-red' : 'text-ink-soft'}`} />
            <span className="text-2xl font-bold">{streak.shown}</span>
            <span className="text-sm text-ink-soft">day{streak.shown === 1 ? '' : 's'}</span>
          </div>
          <p className="mt-1 text-xs text-ink-soft">{streakLine}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-ink-soft">
            <Icon name="snow" className="h-3.5 w-3.5" /> {profile.freezes} freeze{profile.freezes === 1 ? '' : 's'} · best {profile.streak.longest}
          </p>
        </Card>
        <Card>
          <div className="text-sm text-ink-soft">Today</div>
          <div className="text-2xl font-bold">
            {Math.floor(minutes)}
            <span className="text-sm font-normal text-ink-soft"> / {settings.dailyGoalMinutes} min</span>
          </div>
          <Bar value={minutes / settings.dailyGoalMinutes} className="mt-2" color="bg-good" />
          <p className="mt-1 text-xs text-ink-soft">
            {today?.correct ?? 0} correct · {today?.xp ?? 0} XP
          </p>
        </Card>
      </div>

      <DailyPlan />

      <Card lattice>
        <div className="flex gap-4">
          <span className="vertical-title font-kai text-2xl text-red" aria-hidden="true">
            鲤鱼跳龙门
          </span>
          <div className="space-y-2">
            <h2 className="font-kai text-2xl">
              <Zh py="lǐ yú tiào lóng mén">鲤鱼跳龙门</Zh>
            </h2>
            <p>
              <i>The carp leaps the Dragon Gate.</i> A carp that swims up the Yellow River and clears the falls at the gate becomes a dragon. The
              saying was used of scholars who passed the imperial examinations.
            </p>
            <p className="text-sm text-ink-soft">
              Every right answer here moves you up the examination ladder, from <Zh py="tóng shēng">童生</Zh> to <Zh py="zhuàng yuán">状元</Zh>. XP
              comes only from real recall: things you nearly forgot pay most, things you know cold pay little, and repeats pay nothing.
            </p>
          </div>
        </div>
      </Card>

      <BackupNudge profile={profile} sessions={stats.sessions ?? 0} now={now} />

      <InstallCard sessions={stats.sessions ?? 0} streak={streak.shown} />

      {FEATURES.has('vocab') && <VocabularyCard />}

      <div className={`grid gap-3 ${SHORTCUTS.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {SHORTCUTS.map((t) => (
          <Link key={t.to} to={t.to} className="flex items-center gap-3 rounded-xl border-2 border-line bg-paper-2 px-4 py-3 transition hover:border-red active:scale-[0.99]">
            <span className="font-kai text-2xl text-red" aria-hidden="true">
              {t.zh}
            </span>
            <span>
            <span className="block font-bold">{t.label}</span>
            <span className="hidden text-sm text-ink-soft sm:block">{t.detail}</span>
            </span>
          </Link>
        ))}
      </div>

      <Card className="space-y-3">
        <h2 className="font-kai text-2xl">Today's quests</h2>
        {[...daily, ...weekly].map((q) => {
          const d = questDef(q.def)
          if (!d) return null
          return (
            <div key={q.id}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className={q.done ? 'text-ink-soft line-through' : ''}>
                  {d.period === 'weekly' && <span className="mr-1 rounded bg-red px-1.5 text-xs font-bold text-paper">week</span>}
                  {d.text}
                </span>
                <span className="shrink-0 tabular-nums text-ink-soft">
                  {q.done ? <Icon name="check" className="inline h-4 w-4 text-good" /> : `${Math.floor(q.progress)}/${d.target}`} · +{d.xp}
                </span>
              </div>
              <Bar value={q.progress / d.target} className="mt-1 h-1.5" color={q.done ? 'bg-good' : 'bg-red'} />
            </div>
          )
        })}
      </Card>
    </div>
  )
}

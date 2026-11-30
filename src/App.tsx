import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { prefersReducedMotion, useSettings } from './db/settings'
import { setSoundEnabled } from './audio/sound'
import { setHapticsEnabled } from './audio/haptics'
import { onAppOpen } from './rewards/service'
import { levelInfo } from './rewards/levels'
import { dayKey, streakStatus } from './rewards/streak'
import { useProfile } from './hooks/live'
import { JuiceLayer, useJuice } from './components/juice'
import { Seal } from './components/ui'
import { FEATURES } from './features'
import { Button, Icon } from './components/ui'
import { ErrorBoundary } from './components/ErrorBoundary'
import { pendingUpdate, subscribe, takeOfflineReady } from './lib/pwa'
import Home from './pages/Home'
import { clearLoadFailure, useLoadFailure } from './lib/loadFailure'
import { withRetry } from './lib/retry'

/** A lazily loaded page whose download is retried (the ErrorBoundary covers a failure that sticks). */
// oxlint-disable-next-line no-explicit-any -- the page's own props, as React.lazy types them
const lazyPage = <C extends ComponentType<any>>(load: () => Promise<{ default: C }>) => lazy(() => withRetry(load, [400, 1500], false))

const Trophies = lazyPage(() => import('./pages/Trophies'))
const Settings = lazyPage(() => import('./pages/Settings'))
const Attributions = lazyPage(() => import('./pages/Attributions'))
const Stats = lazyPage(() => import('./pages/Stats'))
const Review = lazyPage(() => import('./pages/Review'))
const WordPage = lazyPage(() => import('./pages/Word'))
const Dictionary = lazyPage(() => import('./pages/Dictionary'))
const Write = lazyPage(() => import('./pages/Write'))
const Placement = lazyPage(() => import('./pages/Placement'))
const Record = lazyPage(() => import('./pages/Record'))
const ReaderPage = lazyPage(() => import('./pages/Reader').then((m) => ({ default: m.ReaderPage })))
const StoryView = lazyPage(() => import('./pages/Reader').then((m) => ({ default: m.StoryView })))
const StoryQuiz = lazyPage(() => import('./pages/Reader').then((m) => ({ default: m.StoryQuiz })))
const SentenceSetView = lazyPage(() => import('./pages/Reader').then((m) => ({ default: m.SentenceSetView })))
const ListeningPage = lazyPage(() => import('./pages/Listening').then((m) => ({ default: m.ListeningPage })))
const ListenRun = lazyPage(() => import('./pages/Listening').then((m) => ({ default: m.ListenRun })))
const GamesHub = lazyPage(() => import('./pages/Games').then((m) => ({ default: m.GamesHub })))
const PuzzleRun = lazyPage(() => import('./pages/Games').then((m) => ({ default: m.PuzzleRun })))
const Arcade = lazyPage(() => import('./pages/Arcade'))
const Speed = lazyPage(() => import('./pages/Speed'))
const BossPage = lazyPage(() => import('./pages/Boss'))
const CardsPage = lazyPage(() => import('./pages/Cards').then((m) => ({ default: m.CardsPage })))
const CardPage = lazyPage(() => import('./pages/Cards').then((m) => ({ default: m.CardPage })))
const Garden = lazyPage(() => import('./pages/Garden'))
const IdiomsPage = lazyPage(() => import('./pages/Idioms').then((m) => ({ default: m.IdiomsPage })))
const IdiomsPractice = lazyPage(() => import('./pages/Idioms').then((m) => ({ default: m.IdiomsPractice })))
const CoursePage = lazyPage(() => import('./pages/Course').then((m) => ({ default: m.CoursePage })))
const UnitPage = lazyPage(() => import('./pages/Course').then((m) => ({ default: m.UnitPage })))
const LessonPage = lazyPage(() => import('./pages/Course').then((m) => ({ default: m.LessonPage })))
const TrainersHub = lazyPage(() => import('./pages/Trainers').then((m) => ({ default: m.TrainersHub })))
const TrainerPage = lazyPage(() => import('./pages/Trainers').then((m) => ({ default: m.TrainerPage })))
const TrainerRun = lazyPage(() => import('./pages/Trainers').then((m) => ({ default: m.TrainerRun })))

/** The main sections; one shows once its feature ships (src/features.ts). */
const NAV: { to: string; label: string; icon: string; feature?: string }[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/course', label: 'Course', icon: 'path', feature: 'course' },
  { to: '/review', label: 'Review', icon: 'cards', feature: 'vocab' },
  { to: '/reader', label: 'Read', icon: 'book', feature: 'reader' },
  { to: '/trainers', label: 'Practice', icon: 'target', feature: 'trainers' },
  { to: '/dictionary', label: 'Dictionary', icon: 'table', feature: 'dictionary' },
  { to: '/trophies', label: 'Trophies', icon: 'trophy' },
].filter((n) => !n.feature || FEATURES.has(n.feature))
// the bottom bar holds six at most; Trophies is also one tap away in the header
const BOTTOM = NAV.length > 6 ? NAV.filter((n) => n.to !== '/trophies') : NAV
const IN_SESSION = ['/practice', '/review', '/drill', '/lesson', '/placement', '/listen/', '/write/']
/** Full-screen sessions hide the navigation and the update banner. */
export const inSessionPath = (p: string) =>
  (IN_SESSION.some((x) => p.startsWith(x)) && !/^\/lesson\/[^/]+\/read$/.test(p)) || /^\/trainer\/[^/]+\/[^/]+|\/quiz$|^\/arcade|^\/crossword\/.|^\/puzzle\/|^\/speed|^\/boss\/|^\/adventure\/\d|^\/idioms\/practice|^\/wu\/lesson/.test(p)

/** Applies theme, skin, motion and audio preferences to the document. */
function Preferences() {
  const s = useSettings()
  const profile = useProfile()
  useEffect(() => {
    const root = document.documentElement
    if (s.theme === 'system') delete root.dataset.theme
    else root.dataset.theme = s.theme
    root.dataset.skin = profile.skin
    const reduce = prefersReducedMotion(s)
    root.dataset.motion = reduce ? 'reduce' : s.reduceMotion === 'off' ? 'full' : ''
    setSoundEnabled(s.sound)
    setHapticsEnabled(s.haptics)
  }, [s, profile.skin])
  return null
}

function AppOpen() {
  const juice = useJuice()
  useEffect(() => {
    void onAppOpen(Date.now()).then((r) => {
      if (r.happyHourStarted) juice.toast({ title: 'Happy hour · 良辰', body: 'Double XP for the next 15 minutes.', tone: 'gold' })
    })
  }, [juice])
  return null
}

function Header() {
  const profile = useProfile()
  const li = levelInfo(profile.xp)
  const streak = streakStatus(profile.streak, profile.freezes, dayKey(Date.now()))
  const { pathname } = useLocation()
  const inSession = inSessionPath(pathname)
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <NavLink to="/" className="flex min-h-11 items-center gap-2">
          <Seal text="龙门" size="sm" />
          <span className="font-kai text-2xl text-ink" lang="zh-CN">
            龙门
          </span>
          <span className="sr-only">Lóngmén, home</span>
        </NavLink>
        {!inSession && (
          <nav className="hidden gap-5 text-sm sm:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end className={({ isActive }) => (isActive ? 'font-bold text-red' : 'text-ink-soft hover:text-red')}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3 text-sm font-bold">
          <span className={`flex items-center gap-1 ${streak.status === 'done-today' ? 'text-red' : 'text-ink-soft'}`} title="Streak">
            <Icon name="flame" filled className="h-5 w-5" />
            {streak.shown}
          </span>
          <NavLink to="/trophies" className="flex min-h-11 items-center rounded-full bg-paper-2 px-3 hover:text-red" title={`${li.rank.en}, level ${li.level}: trophies`}>
            Lv {li.level}
          </NavLink>
          <NavLink to="/settings" className="flex h-11 w-11 items-center justify-center text-ink-soft hover:text-red" aria-label="Settings">
            <Icon name="gear" className="h-5 w-5" />
          </NavLink>
        </div>
      </div>
    </header>
  )
}

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Today'], [/^\/course/, 'Course'], [/^\/unit\//, 'Unit'], [/^\/lesson\//, 'Lesson'], [/^\/review/, 'Review'],
  [/^\/practice/, 'Practice session'], [/^\/placement/, 'Placement test'], [/^\/settings\/record/, 'Record Shanghainese'], [/^\/grammar\/./, 'Grammar point'], [/^\/grammar/, 'Grammar'],
  [/^\/dictionary/, 'Dictionary'], [/^\/word\//, 'Word'], [/^\/write\//, 'Write'], [/^\/drill/, 'Drill'], [/^\/trainers?/, 'Practice'],
  [/^\/reader/, 'Read'], [/^\/story\//, 'Story'], [/^\/dialogue\//, 'Dialogue'], [/^\/listen/, 'Listening'],
  [/^\/games/, 'Games'], [/^\/arcade/, 'Character arcade'], [/^\/crossword/, 'Component puzzle'], [/^\/puzzle/, 'Component puzzle'], [/^\/speed/, 'Speed match'], [/^\/boss\//, 'Boss battle'],
  [/^\/cards?/, 'Cards'], [/^\/garden/, 'Your garden'], [/^\/adventure/, 'Adventure'], [/^\/idioms/, 'Idioms'], [/^\/wu/, 'Shanghainese'],
  [/^\/stats/, 'Your stats'], [/^\/trophies/, 'Trophies'], [/^\/settings/, 'Settings'], [/^\/attributions/, 'Attributions'],
]

/** Names every page: the browser tab, a heading for screen readers while the page has none of its own, and focus
 *  on navigation (unless the new page already focused a field). */
function PageTitle() {
  const { pathname } = useLocation()
  const [needH1, setNeedH1] = useState(false)
  const title = TITLES.find(([re]) => re.test(pathname))?.[1] ?? '龙门'
  useEffect(() => {
    document.title = `${title} · 龙门 Lóngmén`
    const main = document.getElementById('main')
    const active = document.activeElement
    if (main && (!active || active === document.body || active.closest('header, nav'))) main.focus({ preventScroll: true })
    // pages load lazily and may render their heading late: watch for it instead of guessing a delay
    const check = () => setNeedH1(!main?.querySelector('h1:not(.sr-only)'))
    check()
    const obs = new MutationObserver(check)
    if (main) obs.observe(main, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [pathname, title])
  return needH1 ? <h1 className="sr-only">{title}</h1> : null
}

/** Offers a new version once the learner isn't in a session; announces when the app is ready offline. */
function UpdatePrompt() {
  const { pathname } = useLocation()
  const juice = useJuice()
  const juiceRef = useRef(juice)
  juiceRef.current = juice
  const [apply, setApply] = useState(() => pendingUpdate())
  const [dismissed, setDismissed] = useState<(() => void) | null>(null)
  // subscribe once: re-subscribing on every render would re-announce, and a toast re-renders this component
  useEffect(() => {
    const sync = () => {
      setApply(() => pendingUpdate())
      if (takeOfflineReady()) juiceRef.current.toast({ title: 'Ready to work offline', body: '龙门 now works without a connection.', tone: 'red' })
    }
    sync()
    return subscribe(sync)
  }, [])
  // "Later" hides this update only; a newer one shows again
  if (!apply || dismissed === apply || inSessionPath(pathname)) return null
  return (
    <div role="status" className="anim-rise fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-md items-center gap-3 rounded-xl border-2 border-red bg-paper p-3 shadow-lg sm:bottom-4">
      <span className="flex-1 text-sm">A new version of 龙门 is ready.</span>
      <Button variant="secondary" onClick={() => setDismissed(() => apply)}>
        Later
      </Button>
      <Button onClick={apply}>Update</Button>
    </div>
  )
}

/** A download failed for good (after retries): say so, with a way out, instead of a page stuck on "Loading…". */
function LoadFailureBanner() {
  const failed = useLoadFailure()
  const { pathname } = useLocation()
  // another page is another try: clear it when the learner moves on (a failure there arrives after this)
  const shownOn = useRef(pathname)
  useEffect(() => {
    if (pathname === shownOn.current) return
    shownOn.current = pathname
    clearLoadFailure()
  }, [pathname])
  if (!failed) return null
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  return (
    <div role="alert" className="mb-4 flex items-center gap-3 rounded-xl border-2 border-red bg-paper p-3">
      <span className="flex-1 text-sm">
        {offline ? "You're offline, and part of this page isn't saved on your device yet." : "Part of this page didn't download. It's usually a patchy connection."} Your progress is safe.
      </span>
      <Button onClick={() => location.reload()}>Try again</Button>
      <button type="button" onClick={clearLoadFailure} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft hover:text-red" aria-label="Dismiss">
        <Icon name="x" className="h-5 w-5" />
      </button>
    </div>
  )
}

function BottomNav() {
  const { pathname } = useLocation()
  if (inSessionPath(pathname)) return null
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] sm:hidden" aria-label="Main">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${BOTTOM.length}, minmax(0, 1fr))` }}>
        {BOTTOM.map((n) => (
          <NavLink key={n.to} to={n.to} end className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'text-red' : 'text-ink-soft'}`}>
            <Icon name={n.icon} className="h-6 w-6" />
            {n.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** The routes. A page that throws or can't load shows a message; moving to another page clears it. */
function Pages() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<p className="py-12 text-center text-ink-soft">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/trophies" element={<Trophies />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/attributions" element={<Attributions />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/review" element={<Review />} />
          <Route path="/word/:id" element={<WordPage />} />
          <Route path="/dictionary" element={<Dictionary />} />
          <Route path="/write/:id" element={<Write />} />
          <Route path="/course" element={<CoursePage />} />
          <Route path="/unit/:id" element={<UnitPage />} />
          <Route path="/lesson/:id/:mode" element={<LessonPage />} />
          <Route path="/placement" element={<Placement />} />
          <Route path="/settings/record" element={<Record />} />
          <Route path="/reader" element={<ReaderPage />} />
          <Route path="/reader/set/:level/:n" element={<SentenceSetView />} />
          <Route path="/story/:id" element={<StoryView />} />
          <Route path="/story/:id/quiz" element={<StoryQuiz />} />
          <Route path="/dialogue/:id" element={<StoryView listening />} />
          <Route path="/dialogue/:id/quiz" element={<StoryQuiz listening />} />
          <Route path="/listening" element={<ListeningPage />} />
          <Route path="/listen/:mode" element={<ListenRun />} />
          <Route path="/games" element={<GamesHub />} />
          <Route path="/puzzle/:mode" element={<PuzzleRun />} />
          <Route path="/arcade" element={<Arcade />} />
          <Route path="/speed" element={<Speed />} />
          <Route path="/boss/:id" element={<BossPage />} />
          <Route path="/cards" element={<CardsPage />} />
          <Route path="/card/:id" element={<CardPage />} />
          <Route path="/garden" element={<Garden />} />
          <Route path="/idioms" element={<IdiomsPage />} />
          <Route path="/idioms/practice" element={<IdiomsPractice />} />
          <Route path="/trainers" element={<TrainersHub />} />
          <Route path="/trainer/:id" element={<TrainerPage />} />
          <Route path="/trainer/:id/:mode" element={<TrainerRun />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <HashRouter>
      <JuiceLayer>
        <Preferences />
        <AppOpen />
        <Header />
        <main id="main" tabIndex={-1} className="mx-auto max-w-3xl px-4 pb-24 pt-4 outline-none sm:pb-8">
          <PageTitle />
          <LoadFailureBanner />
          <Pages />
        </main>
        <UpdatePrompt />
        <BottomNav />
      </JuiceLayer>
    </HashRouter>
  )
}

import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { updateSettings, useSettings, type Settings as S } from '../db/settings'
import { importProgress, parseBackup, resetProgress, BackupError } from '../db/backup'
import { exportAndDownload, useBackupState } from '../lib/backupReminder'
import { speak, ttsSupported, useMandarinVoices } from '../audio/tts'
import { downloadIcs, reminderIcs } from '../lib/ics'
import { VoiceHelp } from '../components/VoiceHelp'
import { recognitionSupported } from '../audio/speech'
import { Zh } from '../components/Zh'
import { Button, Card, Toggle } from '../components/ui'
import { OfflineSection } from '../components/OfflineSettings'
import { FEATURES } from '../features'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { State } from '../srs/fsrs'
import { getFit, retentionFor, reviewsPerDay, usableK } from '../srs/memory'

function RetentionSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const loads = useWorkloads(RETENTION_TARGETS)
  return (
    <div>
      <Select
        label="Remember"
        value={value}
        options={RETENTION_TARGETS.map((t, i) => [t, `${Math.round(t * 100)}%${loads ? ` · ${perDay(loads[i]!)}` : ''}`] as [number, string])}
        onChange={onChange}
      />
      <p className="-mt-1 pb-1 text-sm text-ink-soft">
        How much of what you've learned to keep. Remembering more costs more reviews; the schedule is fitted to your own memory (see Stats).
      </p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="space-y-1">
      <h2 className="mb-1 font-kai text-xl">{title}</h2>
      {children}
    </Card>
  )
}

/** Reviews a day each retention target would cost for the learner's current deck, with their fitted memory. */
function useWorkloads(targets: number[]): number[] | null {
  return useLiveQuery(async () => {
    const [cards, fit] = await Promise.all([db.srs.where('state').equals(State.Review).toArray(), getFit()])
    return cards.length ? targets.map((t) => reviewsPerDay(cards, retentionFor(t, usableK(fit)))) : null
  }, [targets.join()]) ?? null
}

const RETENTION_TARGETS = [0.8, 0.85, 0.9, 0.95]
const perDay = (n: number) => (n < 1 ? 'under 1 review a day' : `about ${Math.round(n)} review${Math.round(n) === 1 ? '' : 's'} a day`)

function Select<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4 py-2">
      <span>{label}</span>
      <select
        value={String(value)}
        onChange={(e) => onChange(options.find((o) => String(o[0]) === e.target.value)![0])}
        className="rounded-lg border border-line bg-paper px-3 py-2"
      >
        {options.map(([v, l]) => (
          <option key={String(v)} value={String(v)}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}

const IME_HELP: [string, string][] = [
  ['Windows', 'Settings → Time & language → Language & region → Add a language → Chinese (Simplified, China). The Microsoft Pinyin IME comes with it; switch with Win + Space.'],
  ['macOS', 'System Settings → Keyboard → Text Input → Edit → + → Chinese, Simplified → Pinyin – Simplified. Switch with Ctrl + Space (or the Fn/globe key).'],
  ['iPhone / iPad', 'Settings → General → Keyboard → Keyboards → Add New Keyboard → Chinese (Simplified) → Pinyin – QWERTY (and Handwriting, if you like). Switch with the globe key.'],
  ['Android (Gboard)', 'Gboard settings → Languages → Add keyboard → 中文（中国） → Pinyin (and Handwriting). Switch with the globe key or by long-pressing space.'],
]

export default function Settings() {
  const s = useSettings()
  const set = (patch: Partial<S>) => void updateSettings(patch)
  const { voices, ready } = useMandarinVoices()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator

  const backup = useBackupState()
  const doExport = async () => {
    await exportAndDownload(Date.now())
    setMsg('Progress exported. Keep the file somewhere safe.')
  }
  const doImport = async (f: File) => {
    try {
      const b = parseBackup(await f.text())
      if (!confirm(`Replace ALL current progress with the backup from ${b.exportedAt.slice(0, 10)}?`)) return
      await importProgress(b)
      setMsg('Progress imported.')
    } catch (e) {
      setMsg(e instanceof BackupError ? e.message : 'Import failed.')
    }
  }
  const doReset = async () => {
    if (!confirm('Delete ALL progress on this device? Export a backup first if you might want it back.')) return
    if (!confirm('Really delete everything? This cannot be undone.')) return
    await resetProgress()
    setMsg('All progress deleted.')
  }

  return (
    <div className="space-y-4">
      {msg && (
        <p className="rounded-lg border border-red bg-paper-2 px-4 py-2" role="status">
          {msg}
        </p>
      )}
      <Section title="Learning">
        <Select
          label="Daily goal"
          value={s.dailyGoalMinutes}
          options={[5, 10, 15, 20, 30, 45, 60].map((m) => [m, `${m} minutes`] as [number, string])}
          onChange={(v) => set({ dailyGoalMinutes: v })}
        />
        {FEATURES.has('vocab') && (
          <Select
            label="New words per day"
            value={s.newCardsPerDay}
            options={[0, 5, 10, 15, 20, 30, 50].map((n) => [n, n ? `${n} words` : 'none (reviews only)'] as [number, string])}
            onChange={(v) => set({ newCardsPerDay: v })}
          />
        )}
        {FEATURES.has('vocab') && <RetentionSelect value={s.retention} onChange={(v) => set({ retention: v })} />}
        {FEATURES.has('course') && (
        <div className="flex min-h-11 items-center justify-between gap-4 py-2">
          <span>
            <span className="block">Placement test</span>
            <span className="block text-sm text-ink-soft">Find your level again; units below it can be tested out of.</span>
          </span>
          <Link to="/placement">
            <Button variant="secondary" className="whitespace-nowrap">Take it</Button>
          </Link>
        </div>
        )}
        {FEATURES.has('wu') && (
          <Toggle
            label="Shanghainese track"
            hint="Show the 上海闲话 path on Home and in the daily plan. It assumes Mandarin at HSK 1–2 or above."
            checked={s.wu}
            onChange={(v) => set({ wu: v })}
          />
        )}
        {FEATURES.has('wu') && (
          <div className="flex min-h-11 items-center justify-between gap-4 py-2">
            <span>
              <span className="block">Record Shanghainese</span>
              <span className="block text-sm text-ink-soft">For a native speaker: record the phrases and export them with a licence.</span>
            </span>
            <Link to="/settings/record">
              <Button variant="secondary" className="whitespace-nowrap">Open</Button>
            </Link>
          </div>
        )}
      </Section>

      <Section title="Display">
        <Select
          label="Pinyin over characters"
          value={s.ruby}
          options={[
            ['auto', 'Fade out as your level rises (HSK 1–2 always, 3–4 new words, 5+ tap)'],
            ['always', 'Always'],
            ['new', 'Only on words not yet known'],
            ['tap', 'Tap to reveal'],
            ['never', 'Never'],
          ]}
          onChange={(v) => set({ ruby: v })}
        />
        <Toggle
          label="Tone colours"
          hint="A colour per tone on pinyin. The tone marks always show the tone too, so nothing depends on colour."
          checked={s.toneColors}
          onChange={(v) => set({ toneColors: v })}
        />
        {s.toneColors && <Toggle label="Colour the characters too" checked={s.toneColorHanzi} onChange={(v) => set({ toneColorHanzi: v })} />}
        <p className="py-1 text-lg">
          <span className="text-sm text-ink-soft">Preview: </span>
          <Zh py="wǒ xué zhōng wén" ruby={s.ruby === 'never' ? 'never' : 'always'}>我学中文。</Zh>
        </p>
        <Toggle
          label="Show traditional characters"
          hint="For reference: traditional forms appear next to simplified ones on word pages. Everything you type and write stays simplified."
          checked={s.showTrad}
          onChange={(v) => set({ showTrad: v })}
        />
        <Select label="Theme" value={s.theme} options={[['system', 'Follow device'], ['light', 'Rice paper'], ['dark', 'Ink stone']]} onChange={(v) => set({ theme: v })} />
        <Select label="Animations" value={s.reduceMotion} options={[['system', 'Follow device'], ['off', 'Full'], ['on', 'Reduced']]} onChange={(v) => set({ reduceMotion: v })} />
      </Section>

      <Section title="Typing">
        <Select
          label="Writing answers"
          value={s.input}
          options={[['pinyin', 'Type pinyin'], ['handwriting', 'Write by hand']]}
          onChange={(v) => set({ input: v })}
        />
        <p className="text-sm text-ink-soft">
          Typed pinyin can use tone numbers (<code>ni3 hao3</code>) or marks (<code>nǐ hǎo</code>); <code>v</code> or <code>u:</code> stands for ü.
          To type characters, add a pinyin keyboard to your device:
        </p>
        <details className="text-sm">
          <summary className="cursor-pointer py-2 text-red">How to add a Chinese keyboard</summary>
          <dl className="space-y-2">
            {IME_HELP.map(([os, how]) => (
              <div key={os}>
                <dt className="font-bold">{os}</dt>
                <dd className="text-ink-soft">{how}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Section>

      <Section title="Sound and speech">
        <Toggle label="Sound effects" checked={s.sound} onChange={(v) => set({ sound: v })} />
        {canVibrate && <Toggle label="Vibration" checked={s.haptics} onChange={(v) => set({ haptics: v })} />}
        {!ttsSupported() ? (
          <p className="text-sm text-ink-soft">This browser has no speech synthesis, so listening exercises are skipped.</p>
        ) : ready && voices.length === 0 ? (
          <VoiceHelp />
        ) : (
          <>
            <Select
              label="Voice"
              value={s.ttsVoice}
              options={[['', 'Automatic'], ...voices.map((v) => [v.voiceURI, `${v.name}${v.localService ? '' : ' (online)'}`] as [string, string])]}
              onChange={(v) => set({ ttsVoice: v })}
            />
            <label className="flex min-h-11 items-center justify-between gap-4 py-2">
              <span>Speech speed ×{s.ttsRate.toFixed(2)}</span>
              <input type="range" min={0.5} max={1.3} step={0.05} value={s.ttsRate} onChange={(e) => set({ ttsRate: Number(e.target.value) })} className="accent-red" />
            </label>
            <Button variant="secondary" onClick={() => speak('你好！我们开始吧。', { rate: s.ttsRate, voice: s.ttsVoice })}>
              Test the voice
            </Button>
            {recognitionSupported() && (
              <Toggle
                label="Check my speaking in shadowing"
                hint="Uses the browser's speech recognition. In Chrome the audio is sent to Google's servers, so it's off unless you turn it on."
                checked={s.speechCheck}
                onChange={(v) => set({ speechCheck: v })}
              />
            )}
          </>
        )}
      </Section>

      <Section title="Daily reminder">
        <p className="text-sm text-ink-soft">
          Offline apps can't send notifications on a schedule, so add a repeating event to your calendar instead.
        </p>
        <label className="flex min-h-11 items-center justify-between gap-4 py-2">
          <span>Time</span>
          <input type="time" value={s.reminderTime} onChange={(e) => set({ reminderTime: e.target.value })} className="rounded-lg border border-line bg-paper px-3 py-2" />
        </label>
        <Button variant="secondary" onClick={() => downloadIcs(reminderIcs(s.reminderTime, new Date(), location.href.split('#')[0]!))}>
          Add a daily reminder to my calendar
        </Button>
      </Section>

      <OfflineSection />

      <Section title="Your progress">
        <p className="text-sm text-ink-soft">
          Everything is stored on this device. Export regularly so you never lose it.{' '}
          {backup?.last ? `Last exported ${new Date(backup.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Not exported yet.'}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button onClick={doExport}>Export progress</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            Import progress
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
              const f = e.target.files?.[0]
              // cleared, so choosing the same file again still fires
              e.target.value = ''
              if (f) void doImport(f)
            }}
          />
          <Button variant="ghost" onClick={doReset} className="text-bad">
            Delete all progress
          </Button>
        </div>
      </Section>

      <p className="text-center text-sm text-ink-soft">
        <Link to="/attributions" className="underline">
          Attributions and licences
        </Link>
      </p>
    </div>
  )
}

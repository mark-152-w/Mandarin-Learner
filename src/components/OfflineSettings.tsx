import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setKV } from '../db/db'
import { cancelDownload, cachedCount, formatBytes, loadRecord, startDownload, storageEstimate, useDownload, workerActive, type DownloadRecord } from '../lib/offline'
import { getInstallState, promptInstall, subscribe } from '../lib/pwa'
import { Bar, Button, Card } from './ui'

export const useInstall = () => useSyncExternalStore(subscribe, getInstallState)

/** The iPhone/iPad steps (Safari has no install prompt). */
const IOS_STEPS = 'In Safari, tap the Share button, then "Add to Home Screen". The app then opens full screen and works offline.'

/** Settings row: install the app, say that it is installed, or explain how on iOS. */
function InstallRow() {
  const inst = useInstall()
  return (
    <div className="space-y-1 py-2" data-testid="install-row">
      <h3 className="font-bold">Install the app</h3>
      {inst.installed ? (
        <p className="text-sm text-ink-soft">Installed: you are using the app from your home screen or desktop.</p>
      ) : inst.canPrompt ? (
        <>
          <p className="text-sm text-ink-soft">Add 龙门 to your device: it opens in its own window and starts faster.</p>
          <Button onClick={() => void promptInstall()}>Install the app</Button>
        </>
      ) : inst.iosHint ? (
        <p className="text-sm text-ink-soft">{IOS_STEPS}</p>
      ) : (
        <p className="text-sm text-ink-soft">
          Your browser hasn't offered to install the app. In Chrome or Edge, look for the install icon in the address bar or "Install app" in the menu. In
          Safari on iPhone, use Share → Add to Home Screen. The app works offline in the browser too.
        </p>
      )}
    </div>
  )
}

/** Settings row: save the stroke data for HSK 5–9 characters (everything else is already saved). */
function DownloadRow() {
  const dl = useDownload()
  const [record, setRecord] = useState<DownloadRecord | null>(null)
  const [cached, setCached] = useState<number | null>(null)
  const [est, setEst] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null)
  const refresh = () => {
    void loadRecord().then(setRecord)
    void cachedCount().then(setCached)
    void storageEstimate().then(setEst)
  }
  useEffect(refresh, [dl.status])
  const running = dl.status === 'running'
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  return (
    <div className="space-y-2 py-2" data-testid="download-row">
      <h3 className="font-bold">Download for offline</h3>
      <p className="text-sm text-ink-soft">
        The lessons, words, sentences, stories and the strokes of HSK 1–4 characters are already saved on this device. This also saves the stroke order of
        the characters in HSK 5–9 (about 5 MB), so every character can be watched and written without a connection.
      </p>
      {running && (
        <div>
          <Bar value={dl.total ? dl.done / dl.total : 0} color="bg-red" label="Download progress" />
          <p className="mt-1 text-sm tabular-nums" role="status">
            {dl.done.toLocaleString('en')} / {dl.total.toLocaleString('en')} characters
          </p>
        </div>
      )}
      {dl.status === 'cancelled' && <p className="text-sm" role="status">Download stopped at {dl.done.toLocaleString('en')} of {dl.total.toLocaleString('en')} characters. What was saved stays saved.</p>}
      {dl.status === 'error' && <p className="text-sm text-bad" role="alert">{dl.message}</p>}
      {dl.status === 'done' && <p className="text-sm text-good" role="status">All {dl.total.toLocaleString('en')} characters saved.</p>}
      {dl.status !== 'done' && !running && record && cached !== null && cached >= record.count && (
        <p className="text-sm text-good">
          Saved on {new Date(record.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} ({record.count.toLocaleString('en')} characters).
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {running ? (
          <Button variant="secondary" onClick={cancelDownload}>
            Cancel
          </Button>
        ) : (
          <Button variant={record ? 'secondary' : 'primary'} onClick={() => void startDownload()} disabled={offline}>
            {record ? 'Check and download again' : 'Download stroke order for offline'}
          </Button>
        )}
      </div>
      {offline && <p className="text-sm text-ink-soft">You're offline: connect to download.</p>}
      {!workerActive() && !offline && <p className="text-sm text-ink-soft">The offline service starts after the first load. If this button reports a problem, reload once.</p>}
      {est && (
        <p className="text-sm text-ink-soft" data-testid="storage-estimate">
          Storage: this app uses {formatBytes(est.usage)}
          {est.quota ? ` of ${formatBytes(est.quota)} available` : ''}.
          {est.persisted === true ? ' The browser will keep it.' : est.persisted === false ? ' The browser may clear it if the device runs low on space; downloading asks it not to.' : ''}
        </p>
      )}
    </div>
  )
}

export function OfflineSection() {
  return (
    <Card className="space-y-1">
      <h2 className="mb-1 font-kai text-xl">Offline and install</h2>
      <DownloadRow />
      <InstallRow />
    </Card>
  )
}

const KEY = 'install:dismissed'

/** Home: a small, dismissible nudge to install, shown only to learners who have come back (2+ sessions or a 2-day streak). */
export function InstallCard({ sessions, streak }: { sessions: number; streak: number }) {
  const inst = useInstall()
  // undefined while the row loads (the result is an object, so "never dismissed" is not undefined)
  const dismissed = useLiveQuery(async () => ({ at: ((await db.kv.get(KEY))?.value as number | undefined) ?? 0 }), [])
  if (!dismissed || dismissed.at || inst.installed || (!inst.canPrompt && !inst.iosHint)) return null
  if (sessions < 2 && streak < 2) return null
  return (
    <Card className="space-y-2">
      <h2 className="font-kai text-xl">Keep 龙门 on your device</h2>
      <p className="text-sm text-ink-soft">
        {inst.canPrompt ? 'Install the app to open it in its own window, even without a connection.' : IOS_STEPS}
      </p>
      <div className="flex gap-2">
        {inst.canPrompt && <Button onClick={() => void promptInstall()}>Install the app</Button>}
        <Button variant="secondary" onClick={() => void setKV(KEY, Date.now())}>
          Not now
        </Button>
      </div>
    </Card>
  )
}

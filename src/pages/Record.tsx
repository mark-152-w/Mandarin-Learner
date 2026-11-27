// Record Shanghainese: a helper for a native speaker to record every phrase, trimmed of silence, and export them as a
// zip (WAV files + the manifest the app reads + the licence they chose). Takes stay on this device, in their own
// IndexedDB database (not in progress backups), until exported.
import { useEffect, useRef, useState } from 'react'
import { loadWuPhrases, type WuPhrase } from '../lib/wu'
import { encodeWav, manifestFor, trimBounds, zip } from '../lib/recorder'
import { WuPhraseCard } from '../components/Wu'
import { Button, Card } from '../components/ui'

const LICENCES = ['CC BY 4.0', 'CC0 1.0']
const DB = 'longmen-recordings'

function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('takes')
    r.onerror = () => rej(r.error)
    r.onsuccess = () => res(r.result.transaction('takes', mode).objectStore('takes'))
  })
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))))
const saveTake = async (id: string, wav: Uint8Array<ArrayBuffer>) => req((await store('readwrite')).put(new Blob([wav], { type: 'audio/wav' }), id))
const allTakes = async () => {
  const s = await store('readonly')
  const keys = (await req(s.getAllKeys())) as string[]
  const vals = (await req((await store('readonly')).getAll())) as Blob[]
  return new Map(keys.map((k, i) => [k, vals[i]!]))
}

export default function Record() {
  const [phrases, setPhrases] = useState<WuPhrase[] | null>(null)
  const [takes, setTakes] = useState<Map<string, Blob>>(new Map())
  const [i, setI] = useState(0)
  const [recording, setRecording] = useState(false)
  const [speaker, setSpeaker] = useState('')
  const [licence, setLicence] = useState(LICENCES[0]!)
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<MediaRecorder | null>(null)

  useEffect(() => {
    void loadWuPhrases().then(setPhrases)
    void allTakes()
      .then(setTakes)
      .catch(() => {})
  }, [])

  const start = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      const chunks: Blob[] = []
      mr.ondataavailable = (e) => chunks.push(e.data)
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const ctx = new AudioContext()
        const audio = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer())
        const ch = audio.getChannelData(0)
        const [a, b] = trimBounds(ch, audio.sampleRate)
        if (b - a < audio.sampleRate * 0.2) return setError('That take was silent or too short: try again, a little closer to the microphone.')
        const wav = encodeWav(ch.slice(a, b), audio.sampleRate)
        const id = phrases![i]!.id
        await saveTake(id, wav)
        setTakes((t) => new Map(t).set(id, new Blob([wav], { type: 'audio/wav' })))
        void ctx.close()
      }
      mr.start()
      rec.current = mr
      setRecording(true)
    } catch {
      setError('The microphone is not available: allow it for this site and try again.')
    }
  }
  const stop = () => {
    rec.current?.stop()
    setRecording(false)
  }

  const exportZip = async () => {
    const ids = [...takes.keys()]
    const meta = { speaker: speaker.trim(), licence, date: new Date().toISOString().slice(0, 10) }
    const enc = new TextEncoder()
    const files = [
      { name: 'manifest.json', data: enc.encode(JSON.stringify(manifestFor(ids, meta), null, 2)) },
      { name: 'LICENCE.txt', data: enc.encode(`These ${ids.length} recordings of Shanghainese phrases for 龙门 were made by ${meta.speaker} on ${meta.date}, who licenses them under ${meta.licence}.\n`) },
      ...(await Promise.all(ids.map(async (id) => ({ name: `${id}.wav`, data: new Uint8Array(await takes.get(id)!.arrayBuffer()) })))),
    ]
    const url = URL.createObjectURL(new Blob([zip(files)], { type: 'application/zip' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `longmen-shanghainese-${meta.date}.zip`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!phrases) return <p className="py-12 text-center text-ink-soft">Loading…</p>
  const p = phrases[i]!
  const take = takes.get(p.id)
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Record Shanghainese</h1>
      <Card className="space-y-2 text-sm">
        <p>
          For a native Shanghai speaker. Say each phrase naturally, as you would in conversation. Silence at both ends is trimmed. Your takes stay on this
          device until you export them; the zip has the files, the manifest the app reads and your licence, ready to add to the project.
        </p>
        <p>
          {takes.size} of {phrases.length} recorded. If the written Shanghainese or its romanisation looks wrong, say the phrase the way you would and
          note the correction: phrases marked *not yet checked* are waiting for exactly that.
        </p>
      </Card>
      <Card className="space-y-3">
        <p className="text-xs uppercase tracking-wide text-ink-soft">
          Phrase {i + 1} of {phrases.length}
        </p>
        <WuPhraseCard p={p} compact />
        <div className="flex flex-wrap gap-2">
          {recording ? (
            <Button onClick={stop}>Stop</Button>
          ) : (
            <Button onClick={() => void start()}>{take ? 'Record again' : 'Record'}</Button>
          )}
          {take && !recording && (
            <Button variant="secondary" onClick={() => void new Audio(URL.createObjectURL(take)).play()}>
              Play the take
            </Button>
          )}
          <Button variant="ghost" disabled={i === 0 || recording} onClick={() => setI(i - 1)}>
            Previous
          </Button>
          <Button variant="ghost" disabled={i === phrases.length - 1 || recording} onClick={() => setI(i + 1)}>
            Next
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-bad">
            {error}
          </p>
        )}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-kai text-2xl">Export</h2>
        <label className="block">
          <span className="text-sm">Your name, as it should appear in the credits</span>
          <input value={speaker} onChange={(e) => setSpeaker(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm">Licence</span>
          <select value={licence} onChange={(e) => setLicence(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2">
            {LICENCES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
          <span>I made these recordings myself and license them under {licence}.</span>
        </label>
        <Button className="w-full" disabled={!takes.size || !speaker.trim() || !agree} onClick={() => void exportZip()}>
          Export {takes.size} recording{takes.size === 1 ? '' : 's'}
        </Button>
      </Card>
    </div>
  )
}

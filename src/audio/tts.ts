// Text-to-speech via the Web Speech API (offline when the OS has a Mandarin voice installed). We always speak
// hanzi, never pinyin: engines read bare pinyin badly.
import { useEffect, useState } from 'react'

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

/** Mandarin voices: zh-CN first, then other Mandarin locales (zh-TW, zh-SG). Cantonese (zh-HK, yue) is excluded. */
export function mandarinVoices(): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return []
  const rank = (lang: string) => {
    const l = lang.toLowerCase().replace('_', '-')
    if (l.startsWith('zh-hk') || l.startsWith('yue') || l.includes('hant-hk')) return -1
    if (l === 'zh-cn' || l.startsWith('zh-hans') || l === 'cmn-cn' || l.startsWith('cmn-hans')) return 2
    if (l.startsWith('zh') || l.startsWith('cmn')) return 1
    return -1
  }
  return speechSynthesis
    .getVoices()
    .filter((v) => rank(v.lang) > 0)
    .sort((a, b) => rank(b.lang) - rank(a.lang))
}

/** Whether the voice list is known: the browser has listed its voices, fired voiceschanged, or the wait timed out.
 *  Kept for the whole visit, so session pages don't each wait again on devices with no Mandarin voice. */
let settled = false
const onSettle = new Set<() => void>()
const voicesKnown = () => settled || !ttsSupported() || speechSynthesis.getVoices().length > 0
function settle() {
  if (settled) return
  settled = true
  onSettle.forEach((l) => l())
}

/** Starts the voice check at startup, so the first session page rarely has to wait for it. */
export function primeVoices() {
  if (settled || !ttsSupported()) return
  if (speechSynthesis.getVoices().length) return settle()
  // some browsers (Chrome) fill the list asynchronously; a device without voices never fires the event
  speechSynthesis.addEventListener('voiceschanged', settle, { once: true })
  setTimeout(settle, 1500)
}

export function useMandarinVoices(): { voices: SpeechSynthesisVoice[]; ready: boolean } {
  const [state, setState] = useState(() => ({ voices: mandarinVoices(), ready: voicesKnown() }))
  useEffect(() => {
    if (!ttsSupported()) return
    const update = () => setState({ voices: mandarinVoices(), ready: true })
    primeVoices()
    if (voicesKnown()) {
      settle()
      update()
    }
    onSettle.add(update)
    speechSynthesis.addEventListener('voiceschanged', update)
    return () => {
      onSettle.delete(update)
      speechSynthesis.removeEventListener('voiceschanged', update)
    }
  }, [])
  return state
}

export interface SpeakOptions {
  rate?: number
  voice?: string
  /** 0–2; dialogues give the second speaker a different pitch when only one voice is installed. */
  pitch?: number
  onEnd?: () => void
  onBoundary?: (charIndex: number) => void
}

export function speak(text: string, opts: SpeakOptions = {}) {
  if (!ttsSupported()) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  u.rate = opts.rate ?? 0.9
  if (opts.pitch !== undefined) u.pitch = opts.pitch
  const voices = mandarinVoices()
  const v = voices.find((x) => x.voiceURI === opts.voice) ?? voices.find((x) => x.localService) ?? voices[0]
  if (v) u.voice = v
  if (opts.onEnd) u.onend = opts.onEnd
  if (opts.onBoundary) u.onboundary = (e) => opts.onBoundary!(e.charIndex)
  speechSynthesis.speak(u)
}

export const stopSpeaking = () => ttsSupported() && speechSynthesis.cancel()

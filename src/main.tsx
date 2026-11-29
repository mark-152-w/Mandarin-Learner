import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
// Latin and pinyin (latin-ext holds ǎ ǚ…). The CJK fonts are build-time subsets (src/fonts, see tools/fonts.py).
import '@fontsource/eb-garamond/latin-400.css'
import '@fontsource/eb-garamond/latin-ext-400.css'
import '@fontsource/eb-garamond/latin-400-italic.css'
import '@fontsource/eb-garamond/latin-700.css'
import '@fontsource/eb-garamond/latin-ext-700.css'
import './fonts/fonts.css'
import './index.css'
import App from './App'
import { listenForInstall, setOfflineReady, setUpdateReady } from './lib/pwa'
import { primeVoices } from './audio/tts'

// the install prompt fires early, before React mounts: hold on to it
listenForInstall()

// A new version waits for the learner's go-ahead (UpdatePrompt in App), so it never reloads mid-lesson.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh: () => setUpdateReady(() => void updateSW(true)),
  onOfflineReady: setOfflineReady,
  // installed apps can stay open for days: look for a new version every hour (when online; offline it would fail)
  onRegisteredSW: (_url, reg) => reg && setInterval(() => navigator.onLine && reg.update().catch(() => {}), 60 * 60 * 1000),
})

primeVoices()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

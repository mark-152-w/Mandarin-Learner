// Shown when no Mandarin text-to-speech voice is installed.
const STEPS: [string, string][] = [
  ['Windows', 'Settings → Time & language → Language & region → Add a language → Chinese (Simplified, China), with "Text-to-speech" ticked. Or Settings → Time & language → Speech → Add voices → Chinese (Simplified). Restart the browser afterwards.'],
  ['macOS', 'System Settings → Accessibility → Spoken Content → System voice → Manage Voices… → Chinese (China mainland) → download a voice (e.g. Tingting or Lilian). Restart the browser.'],
  ['iPhone / iPad', 'Settings → Accessibility → Spoken Content → Voices → Chinese (China mainland) → download a voice.'],
  ['Android', 'Settings → System → Languages & input → Text-to-speech output → Preferred engine settings (gear) → Install voice data → Chinese (China) or 中文 (中国).'],
  ['Linux', 'Chromium and Firefox use speech-dispatcher; install a Mandarin voice for it (for example the espeak-ng "cmn" voice). Quality varies a lot.'],
]

export function VoiceHelp() {
  return (
    <div className="rounded-lg border border-line bg-paper p-3 text-sm">
      <p className="font-bold">No Mandarin voice found on this device</p>
      <p className="mt-1 text-ink-soft">
        Listening exercises use your device's built-in voices, which work offline once installed. Add a Mandarin voice (Cantonese voices,
        listed as Hong Kong, don't count):
      </p>
      <dl className="mt-2 space-y-2">
        {STEPS.map(([os, how]) => (
          <div key={os}>
            <dt className="font-bold">{os}</dt>
            <dd className="text-ink-soft">{how}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-ink-soft">Until then, exercises that need audio are left out of your sessions.</p>
    </div>
  )
}

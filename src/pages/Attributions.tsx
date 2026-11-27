// The pinned source list itself (tools/sources.json), so a credit never waits for a dictionary rebuild.
import sources from '../../tools/sources.json'

type Source = {
  name: string
  url: string
  licence: string
  licenceUrl: string
  commit?: string
  /** a reference page: the revision read */
  revised?: string
  /** what was done to the source (CC licences ask for changes to be indicated) */
  changes?: string
  /** where the copy we used came from, when it isn't the source itself */
  via?: { name: string; url: string }
  /** per-author credit list served with the site (relative to the base URL) */
  credits?: string
  /** used while building the data, not shipped */
  buildOnly?: boolean
  provenance?: string
}

const REPO = 'https://github.com/mark-152-w/Mandarin-Learner'
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

export default function Attributions() {
  const all = Object.entries(sources as Record<string, Source>)
  const list = all.filter(([, s]) => !s.buildOnly)
  const build = all.filter(([, s]) => s.buildOnly)
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Attributions</h1>
      <section className="rounded-lg border border-line bg-paper-2 p-4 text-sm">
        <h2 className="font-kai text-lg">This app</h2>
        <p>
          龙门 (Lóngmén) is open source:{' '}
          <a href={REPO} className="underline">
            source code on GitHub
          </a>
          .
        </p>
        <ul className="mt-1 list-disc pl-5">
          <li>
            Code:{' '}
            <a href={`${REPO}/blob/main/LICENSE`} className="underline">
              MIT
            </a>
            .
          </li>
          <li>
            Course content and dictionary data:{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="underline">
              CC BY-SA 4.0
            </a>
            , because the word glosses are adapted from CC-CEDICT (CC BY-SA 4.0).
          </li>
          <li>
            Character data: LGPL-3.0, from Make Me a Hanzi, shipped as a separate data file you can replace (
            <a href={asset('data/LGPL-3.0.txt')} className="underline">
              LGPL
            </a>
            ,{' '}
            <a href={asset('data/GPL-3.0.txt')} className="underline">
              GPL
            </a>
            ).
          </li>
          <li>Stroke-order data: the Arphic Public License, from hanzi-writer-data.</li>
          <li>Example sentences: CC BY 2.0 FR, from Tatoeba, with every author credited.</li>
        </ul>
        <p className="mt-1">
          Details:{' '}
          <a href={`${REPO}/blob/main/CONTENT-LICENSE.md`} className="underline">
            CONTENT-LICENSE.md
          </a>
          .
        </p>
      </section>
      <h2 className="font-kai text-xl">Sources</h2>
      <ul className="space-y-3">
        {list.map(([key, s]) => (
          <li key={key} className="rounded-lg border border-line bg-paper-2 p-4">
            <a href={s.url} className="font-bold text-red underline">
              {s.name}
            </a>
            {s.via && (
              <div className="text-sm">
                Downloaded via{' '}
                <a href={s.via.url} className="underline">
                  {s.via.name}
                </a>
              </div>
            )}
            <div className="text-sm">
              Licence:{' '}
              <a href={s.licenceUrl} className="underline">
                {s.licence}
              </a>
            </div>
            {s.changes && <div className="text-sm text-ink-soft">Changes: {s.changes}</div>}
            {key === 'strokes' && (
              <div className="text-sm">
                <a href={asset('strokes/ARPHICPL.TXT')} className="underline">
                  Arphic Public License
                </a>
                ; credit: Arphic Technology and Make Me a Hanzi.
              </div>
            )}
            {s.credits && (
              <div className="text-sm">
                <a href={asset(s.credits)} className="underline">
                  Authors of every sentence used
                </a>{' '}
                <span className="text-ink-soft">(about 0.7 MB, needs a connection)</span>
              </div>
            )}
            {s.commit && <div className="text-xs text-ink-soft">Version: {s.commit.slice(0, 10)}</div>}
            {s.revised && <div className="text-xs text-ink-soft">Revision: {s.revised}</div>}
          </li>
        ))}
        {build.length > 0 && (
          <li className="rounded-lg border border-dashed border-line p-4 text-sm">
            <p className="font-bold">Used while building the data, not shipped</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {build.map(([key, s]) => (
                <li key={key}>
                  <a href={s.url} className="underline">
                    {s.name}
                  </a>{' '}
                  <span className="text-ink-soft">({s.licence}). {s.provenance ?? s.changes}</span>
                </li>
              ))}
            </ul>
          </li>
        )}
        <li className="rounded-lg border border-line bg-paper-2 p-4 text-sm">
          Fonts, all under the SIL Open Font License 1.1: subsets of LXGW WenKai (霞鹜文楷, by LXGW), renamed Longmen Kai (
          <a href={asset('fonts/OFL-LongmenKai.txt')} className="underline">
            licence
          </a>
          ); subsets of Noto Serif SC (Adobe and Google), renamed Longmen Song (
          <a href={asset('fonts/OFL-LongmenSong.txt')} className="underline">
            licence
          </a>
          ); EB Garamond (The EB Garamond Project Authors, via Fontsource).
        </li>
        <li className="rounded-lg border border-line bg-paper-2 p-4 text-sm">
          Software: React, React Router, Dexie, ts-fsrs and Workbox, under the MIT, Apache 2.0 and ISC licences.{' '}
          <a href={asset('third-party-licenses.txt')} className="underline">
            Full licence texts
          </a>
          .
        </li>
      </ul>
    </div>
  )
}

# 龙门 (Lóngmén): notes for future sessions

Offline PWA Chinese course: HSK 3.0 bands 1–9 in simplified characters, plus a Shanghainese (上海闲话) track.
**Zero runtime API calls**: everything ships as static data. Read `SPEC.md` (the condensed brief and decisions) and
`PROGRESS.md` (status, decisions, review queue). This file covers architecture and conventions.

The architecture is ported from «Медведь» (`mark-152-w/Russian-learner`, read-only reference): same stack, same
reward service, SRS, session runner and data-as-JSON approach. Anything Russian-specific was removed, not adapted.

## Layout

```
tools/                 Node data pipeline (run from repo root; Python only for tools/fonts.py)
  sources.json         every data source: url, pinned commit/date, licence, changes (the Attributions page reads it;
                       an entry with "status" isn't in the build yet)
  validate.mjs         schema + Chinese-text checks; exit 1 on errors
  lib/schemas.mjs      ajv (draft 2020-12) over schemas/*.schema.json
  tests/*.test.mjs     node:test suite (`npm run data:test`)
schemas/               JSON Schemas for every data file (source of truth for TS types: `npm run gen:types`)
scripts/               gen-types, licenses (third-party notices into public/, gitignored), gen-icons (from favicon.svg)
src/data/              generated + hand-written data (errors.json, tags.json, cards-index.json so far)
src/lib/               pinyin.ts (tone marks ↔ numbers, ü spellings; no readings), rng, pwa, relearn, forgetting,
                       statsData (calendar, weekly XP, tone accuracy + confusion matrix, weakTags), backupReminder, ics,
                       cards (card index)
src/engine/grader.ts   Verdict/Response types (Phase 1); the pinyin/tone/hanzi grader lands in Phase 3
src/srs/               fsrs.ts (directions zh-en, en-zh, audio, py, tone, write, wu, pair; ratingFor, writeRating),
                       leech.ts, memory.ts (fitted forgetting curve)
src/db/                Dexie database `longmen` v1, settings, backup (export/import/reset; app id 'longmen')
src/rewards/           pure: xp, levels (科举 ranks), chest (红包/宝箱 tiers), streak, quests, achievements, goals;
                       service.ts persists them
src/audio/             sound.ts (Web Audio, pentatonic), haptics.ts, tts.ts (zh-CN voices, speaks hanzi), speech.ts
src/components/        ui.tsx (Button, Card[lattice], Bar = ink-spread brush stroke, Seal = 印章, Icon, Toggle),
                       Zh.tsx (<Zh py> ruby + tone colours, <Py>), Md.tsx (markdown-lite with {{zh:汉字|hàn zì}}),
                       juice.tsx, SessionSummary.tsx (red envelope / box chest), ForgettingCurve, VoiceHelp, ErrorBoundary
src/pages/             Home (placeholder until Phase 3), Trophies, Stats, Settings, Attributions
src/features.ts        features that exist; quests, achievements and nav items for anything else stay hidden
```

Modules waiting for their phase (SessionRunner, LeechRescue, Review, Town, Cards, the Russian memory tests) are not in
the repo; port them from Russian-learner when their dependencies exist.

## Conventions

- **Levels**: `L1`–`L6` = HSK 3.0 bands 1–6, `L7` = bands 7–9 (shown "HSK 7–9"), `S1`–`S3` = Shanghainese. Unit 0
  (sounds and strokes) is L1 unit 0; Shanghainese S0 is S1 unit 0.
- **Word id** = the simplified form (`书`, `你好`), `:2` for a second HSK entry with the same characters. The `lex`
  fields in the database (attempts, SRS cards, mastery `lex:` keys) hold word ids.
- **Pinyin** in data: tone marks, syllables separated by spaces (`nǐ hǎo`), citation tones (the dictionary's), never
  the sandhi surface tones. Numeric pinyin (`ni3 hao3`, 5 = neutral) alongside. Never write pinyin from memory: take
  it from the data, and anything hand-written is checked by validate.mjs against the dictionary.
- **UI Chinese** (ranks, chests, skins, achievements) carries `zh` + `py` in the source; validate.mjs checks each pair
  against CC-CEDICT (from Phase 2). A Shanghainese title has `wu: true` and no pinyin.
- **Learner model keys**: `tag:<tag>`, `lex:<word>`, `char:<c>` (write items), `tone:<1-5>` (per syllable),
  `err:<error>`, and `tag:mw.<measure word>` (distinct measure words). The tone confusion matrix lives in stats as
  `tconf_<expected>_<given>`.
- **Stats keys** the achievements read include toneCorrect, tone_1…tone_4, perfectToneRound, sandhiYi/Bu,
  charsWritten (distinct characters, first correct write), measureWords, idiomsCorrect, wuCorrect, ziShi.
- Session `kind` strings matter (the plan and trainer stats read them): `trainer-<id>` feeds the trainer stats.
- Tone colours: CSS `--t1…--t5` / classes `tone-1…tone-5`; colour is never the only cue (marks/contours show it).

## How a learning activity plugs in

Same as the Russian app: produce `ExerciseItem`s, render with `<SessionRunner>` (from Phase 3) or call `grade()` and
report every answer through a `RewardSession` (`answer()` per item, `finish()` at the end). Never award XP directly.
When a section ships, add its flag to `src/features.ts` so its quests, achievements and nav item appear.

## Commands

- `npm run check`: tool tests + validate + lint (oxlint) + typecheck + vitest. Must pass before a phase is done.
- `npm run build && npm run e2e`: Playwright smoke test at 390 px; page errors and console errors fail it.
- `npm run dev` / `npm run build` (`BASE=/` for root hosting; default base `/Mandarin-Learner/`).
- `node scripts/gen-icons.mjs` after editing `public/favicon.svg`.

## Look

Scholar's desk, not a takeaway menu: rice paper with an inline SVG fibre, ink, cinnabar (`red` token = actions and
seals), azurite `accent`. Dark = ink stone. Headings `font-kai`, Chinese body `.zh` (Song), Latin EB Garamond
(Fontsource latin + latin-ext only). Motifs: `<Seal>` (stamps in with `anim-stamp`), `<Card lattice>`, ink-spread
`<Bar>`, vertical titles (`.vertical-title`) as decoration only. Skins: porcelain, ink-wash, palace, bamboo,
shanghai-nights, dunhuang (`[data-skin]` in index.css).

## Gotchas (carried over from the Russian app)

- An effect that sets state (or shows a toast) must not re-run on every render: endless updates starve
  react-router's navigation. Keep app-wide events in module stores (`src/lib/pwa.ts`) and give effects stable deps.
- Chromium's `scrollIntoView()` returns a Promise: never return it from a `useEffect` arrow.
- Vitest caches transforms in `node_modules/.vitest-cache`: a new JSON file under an `import.meta.glob` needs that
  folder deleted.
- `npm run data:test` uses a quoted glob (`'tools/tests/*.test.mjs'`); `node --test <dir>` doesn't work on Node 22.

## Working rules (from the brief)

Work in phases; after each: `npm run check` + build + e2e, update CLAUDE.md and PROGRESS.md, commit, push (the
session branch and `main`). Generate first, hand-write second; hand-written Chinese must pass validate.mjs. Never
stub features with "coming soon": hide what isn't built. Flag uncertain content with `"review": true`.

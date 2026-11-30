# 龙门 (Lóngmén): notes for future sessions

Offline PWA Chinese course: HSK 3.0 bands 1–9 in simplified characters, plus a Shanghainese (上海闲话) track.
**Zero runtime API calls**: everything ships as static data. Read `SPEC.md` (the condensed brief and decisions) and
`PROGRESS.md` (status, decisions, review queue). This file covers architecture and conventions.

The architecture is ported from «Медведь» (`mark-152-w/Russian-learner`, read-only reference): same stack, same
reward service, SRS, session runner and data-as-JSON approach. Anything Russian-specific was removed, not adapted.

## Layout

```
tools/                 Node data pipeline (run from repo root; Python only for tools/fonts.py)
  sources.json         every source: url, pinned commit (or npm version / dated export), licence, changes, provenance;
                       `buildOnly` = consulted while building, never shipped (the Attributions page lists both)
  fetch.mjs            downloads sources into tools/raw/ (gitignored; manifest.json has sizes, dates, sha256)
  ingest.mjs           HSK + CC-CEDICT → lexicon, index, syllables; Make Me a Hanzi → chars.json; strokes; caches
  sentences.mjs        Tatoeba → sentences (pinyin-aware segmentation), names.json, coverage.json
  lib/reading.mjs      the shared reader: segmentation agreeing with pinyin-pro, unigram cost, grammar-word context
                       rules (的 地 得 了 着 过 都 会 还), CEDICT-compound preference; used by sentences + fill-pinyin
  fill-pinyin.mjs      fills `py` (and {{zh:X}} → {{zh:X|py}}, cloze prompts with the gap blanked) in content JSON from
                       the dictionary; every polyphone choice → tools/reports/fill-pinyin.md. Run after writing Chinese
  fill-wu.mjs          Shanghainese: phrases' `rom` from Wiktionary (lib/wuphrase.mjs), review checks (Wiktionary,
                       both word lists from tools/raw, lists disagreeing, author notes) → `review`/`why`,
                       {{wu:X}} → {{wu:X|rom}}, src/data/wu-readings.json, tools/reports/wu-review.md. Run after
                       writing Shanghainese
  stories.mjs          tools/stories/*.txt → content/stories/*.json + src/data/stories-index.json; every token an HSK word,
                       a CEDICT word (glossed) or a declared name, reading agreeing with pinyin-pro; hints {=gloss},
                       {@reading} (one of the word's own), {/} (word boundary); report tools/reports/stories.md.
                       Literature (kind literature): lines verbatim from tools/raw/wikisource/<key>.html (pinned in
                       sources.json → wikisource.texts), old forms normalised, OpenCC; {~X} = the pinned edition prints X
  cards.mjs            src/data/content/cards/*.json → src/data/cards-index.json (names, rarities, art; no blurbs). Run after
                       fill-pinyin on the card files
  units.mjs            HSK 1–6 units from the word lists (themes by sense, else frequency; grammar articles on fixed
                       units), then HSK 7–9 by domain (news, business, academic, literature, 成语; one lesson per word at
                       most). Restore l3-0[1-6] after a run (see PROGRESS); report tools/reports/units.md. Keeps hand-written py/summary on regeneration
  attribution.mjs      public/credits/tatoeba.txt from tools/reports/tatoeba-shipped.json
  wu.mjs, lib/wu.mjs   Wiktionary Wu index; yahwe / Qian Nairong → Wugniu converters and their agreement report
  font-chars.mjs       every CJK character shown (core = UI + HSK 1–4, ext = the rest) → tools/cache/font-chars.json
  fonts.py             fonttools: subset + rename LXGW WenKai / Noto Serif SC → src/fonts/*.woff2 + fonts.css
  licenses-audit.mjs   every dist/ file → a source with an allowed licence (last step of `npm run build`)
  validate.mjs         schemas, lexicon, overrides, sentences, hand-written zh/py pairs; exit 1 on errors
  overrides.json       hand corrections: `gloss` (must start one of the word's CEDICT senses), `reading`; each with a note
  cache/               committed build caches for CI: cedict-readings.json, wiktionary-wu.json (CC BY-SA, not shipped);
                       font-chars.json
  lib/schemas.mjs      ajv (draft 2020-12) over schemas/*.schema.json; lib/cedict.mjs parser
  reports/             generated: ingest.md, sentences.md, wu-sources.md, fonts.md
  tests/*.test.mjs     node:test suite (`npm run data:test`): schemas, fonts, Wu converters, licence audit
schemas/               JSON Schemas for every data file (source of truth for TS types: `npm run gen:types`)
scripts/               gen-types, licenses (third-party notices into public/, gitignored), gen-icons (from favicon.svg)
src/data/              generated + hand-written data
  lexicon/L1…L7.json   HSK words (word.schema.json); index.json = [id, num, gloss, level, freq] for search;
                       idioms.json = the dictionary's idioms + ids of words of 4+ characters (tools/lib/idioms.mjs, written
                       by ingest) so the idiom trainer needn't load every band
  sentences/L1…L7.json Tatoeba sentences: {id "t:<n>", zh, py (one syllable per Han char), en[], lv, w [[s,e,id]]}
  syllables.json       toneless syllable inventory + a one-character word per syllable+tone (for TTS)
  names.json           the few names allowed in sentences (汤姆…), with CEDICT readings
  stats/coverage.json  share of word tokens covered by the N most frequent HSK words
  errors.json, tags.json, cards-index.json
src/fonts/             generated subsets (longmen-{kai,song}-{core,ext}.woff2) + fonts.css; never edit by hand
public/data/chars.json character data (LGPL, fetched at runtime) + LGPL/GPL texts; public/strokes/{core,ext}/
                       hanzi-writer-data per character (core = HSK 1–4, precached) + ARPHICPL.TXT; public/fonts/OFL-*;
                       public/credits/tatoeba.txt
src/lib/               pwa.ts (update/offline events, install prompt store), offline.ts ("Download for offline": ext strokes into the
                       `strokes-ext` cache, storage estimate; see PROGRESS "Offline: what's cached"), lexicon.ts (loadLevel, wordsUpTo, loadIndex, loadChars, strokeUrl, SYLLABLES), sentences.ts,
                       pinyin.ts (tone marks ↔ numbers, ü spellings; no readings; tools import it too), rng, pwa, relearn, forgetting,
                       statsData (calendar, weekly XP, tone accuracy + confusion matrix, weakTags), backupReminder, ics,
                       cards (card index)
src/engine/            grader.ts (all item types; Response kinds text/choice/tiles/tones/index/match/write/self),
                       pinyinGrade.ts (parse typed pinyin with the syllable inventory, sandhi allowedTones, diagnoses;
                       tools import it), generators.ts (meaning, listen, en→zh among look-alikes/homophones, pinyin, tone,
                       write, guess, pair, match, dictation), tones.ts (single, 20 pairs, sandhi surface forms, weak tones),
                       drills.ts (registry for unit JSON: contrasts, tone-marks, tone-single, tone-pairs, tone-words,
                       sandhi, write, radicals, meaning-part, type-pinyin, pinyin, meaning, listen, en-zh, match, guess,
                       word-cloze, mw, de-cloze, look-alike, family, tagged = hand-written items by tag),
                       placement.ts (staircases per skill, item bank), measure.ts (量词 from CEDICT classifiers),
                       sentenceGen.ts (的/地/得 and word gaps from sentences, gapPinyin), charGen.ts (look-alikes,
                       phonetic families); wu.ts (Shanghainese: meaning, from Mandarin, typing Wugniu, tone, sandhi,
                       character reading); speed.ts, arcade.ts, puzzle.ts (component puzzle, daySeed), boss.ts (HP,
                       hearts, revenge items, bossOf: art + HP per unit), garden.ts (ten features × five levels);
                       answer.test-helper.ts (rightAnswer for tests; not a test file)
src/srs/               fsrs.ts (directions zh-en, en-zh, audio, py, tone, write, wu, pair; ratingFor, writeRating),
                       deck.ts (tiers: zh-en+audio, en-zh, py, tone, write unlock at stability 5; cardToItem; recordReview;
                       addWord(…, taught) for lesson words: no guess as their first card),
                       confusion.ts (a picked deck word = a mix-up; pair card on the 2nd occasion), leech.ts, memory.ts
                       (refit + stored /stats curve in kv `memory:report`; the work runs in memory.worker.ts over
                       memoryModel.ts, the pure maths)
src/db/                Dexie database `longmen` v1, settings, backup (export/import/reset; app id 'longmen')
src/rewards/           pure: xp, levels (科举 ranks), chest (红包/宝箱 tiers), streak, quests, achievements, goals;
                       service.ts persists them
src/audio/             sound.ts (Web Audio, pentatonic), haptics.ts, tts.ts (zh-CN voices, speaks hanzi), speech.ts
src/components/        exercises.tsx (all views), SessionRunner.tsx (`words` map, grades with SYLLABLES), Strokes.tsx
                       (StrokeAnimation, WriteQuiz via hanzi-writer, fetchStrokes core→ext), ToneContour.tsx (Chao letters),
                       Article.tsx (+ panels tones/strokes/radicals/contrasts), ExampleList.tsx (SentenceText: linked
                       words with per-word ruby), LeechRescue.tsx,
                       ui.tsx (Button, Card[lattice], Bar = ink-spread brush stroke, Seal = 印章, Icon, Toggle),
                       Zh.tsx (<Zh py> ruby + tone colours, <Py>), Md.tsx (markdown-lite with {{zh:汉字|hàn zì}}),
                       juice.tsx, SessionSummary.tsx (red envelope / box chest), ForgettingCurve, VoiceHelp, ErrorBoundary,
                       WordIntro.tsx (a lesson's new-word card), WordSheet.tsx (reader look-up sheet), BossArt.tsx
                       (parametric opera masks), CardFace.tsx (card art per set kind, NewCard), juice.tsx CarpToDragon, Wu.tsx (WuText ruby, WuRom, WuContour, WuAudio /
                       "no recording yet", WuPhraseCard/List, WuTonesPanel, WuSandhiPanel)
src/pages/             Home (plan + coverage), Course (/course, /unit/:id, /lesson/:id/{read,practice,checkpoint}), Review,
                       Word (/word/:id), Dictionary (/dictionary?q=), Write (/write/:id), Trainers (/trainers,
                       /trainer/:id, /trainer/:id/:mode: tones + lib/trainers.ts), Placement (/placement), Record
                       (/settings/record: native-speaker recordings → zip), Reader (/reader, /reader/set/:level/:n,
                       /story/:id[/quiz], /dialogue/:id[/quiz]), Listening (/listening, /listen/:mode), Games (/games,
                       /puzzle/:mode), Arcade, Speed, Boss (/boss/:unit), Cards (/cards, /card/:id), Garden, Trophies,
                       Stats, Settings, Attributions
src/data/content/      articles/*.json (article.schema: sections with markdown, pattern, table, examples, `show` panel),
                       units/*.json (unit.schema: lessons with article + words + drills, checkpoint; l1-00 by hand,
                       l1-01…l7-15 from tools/units.mjs; s1-00…s3-03 Shanghainese, lessons with `phrases`),
                       idioms/idioms.json (idiom.schema: 成语, sayings, 歇后语 with stories; ids cy-*),
                       exercises/grammar.json (hand-written, ids ex-g-*), wu/*.json (Shanghainese phrases, ids wu-<file>-NN)
src/features.ts        features that exist; quests, achievements and nav items for anything else stay hidden
```

The 1930s adventure is not in the repo (dropped for budget, as the brief allows); idioms: src/engine/idioms.ts (meaning
quiz, complete-the-idiom over the hand-written and dictionary idioms), src/pages/Idioms.tsx (/idioms, /idioms/practice,
session kind `idioms`, items tagged `chengyu` bump idiomsCorrect). `src/lib/`: also content.ts (UNITS, loadArticle,
loadHandwritten), course.ts (progress in kv `course`, PASS_MARK 0.8, canTestOut, nextUnit skips test-out units),
drillContext.ts, plan.ts (daily plan, coverageOf; weak tag → its trainer mode), search.ts (dictionary search),
learner.ts (level: placement or the furthest unit passed, whichever is higher), trainers.ts (trainer modes as drill
lists, modeForTag), rubyLevel.ts (module store: 'auto' ruby = always HSK 1–2, new words 3–4, tap 5+), wugniu.ts
(parse Wiktionary notation, citation tones and sandhi tables from Xu & Tang 1988, typed-answer normalising), wu.ts
(loadWuPhrases, loadRecordings from public/wu/phrases/manifest.json), recorder.ts (trim, WAV, zip; pure), stories.ts
(STORY_INDEX, loadStory, reading progress in kv `reader`, recordRead, sentenceSets: a band's sentences shortest first in
tens, ids set:<level>:<n>).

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

- **Lessons**: `/lesson/:id/read` first offers a guess session (`/lesson/:id/guess`, kind `guess`, pretest items; kv
  `guessed:<lesson>` once done or skipped), then the word cards and the article, then `/practice`. Finishing practice
  marks the lesson and adds its card-worthy words with `taught`. Every HSK 1–3 word is in exactly one lesson of its
  band (units.test); regenerate units with `node tools/units.mjs && node tools/fill-pinyin.mjs src/data/content/units/*.json`.
- **Grammar tags** `g.*` (tags.json, each with its article). Hand-written distractors must be wrong in context: a
  distractor that also makes a grammatical sentence (我有学生 for 我是学生) is a bug even when the English rules it out.
- Placement result in kv `placement` {level, skills, ts}; units below it that aren't started show "test out".

- **Shanghainese phrases** (`content/wu/*.json`, wu-phrase.schema): write `wu`, `en`, `mandarin.zh`, `kind`, `note`;
  never `rom`, `review` or `why` (fill-wu writes them). Choose among Wiktionary's readings with `pick` (toneless
  spelling) only when a source shows which; fix a bad split with `seg` ("几|个|人"). A character Wiktionary lacks
  can't ship: rephrase. Your own doubts go in `why` as `{check: 'author'}`. Then `node tools/fill-wu.mjs &&
  node tools/fill-pinyin.mjs src/data/content/wu/*.json`. Inline Shanghainese in markdown is `{{wu:侬好}}`.
- Wiktionary Wugniu notation: superscript before a hyphen-joined domain = the tone it's said with; subscripts =
  later syllables' own tones; ⁰ = no tone (particles). `src/lib/wugniu.ts` parses it.
- Shanghainese units: level S1–S3, `wu: true` on their Chinese title (no pinyin), drills `wu-*` with `phrases` or
  `tags` params. wu cards: kind/dir `wu`, `lex` = phrase id. Session kinds `wu-lesson`, `wu-checkpoint`.
- Never let a Mandarin voice read Shanghainese. Recordings only from the manifest, each with speaker + licence.

- **Literature**: `tools/stories/lit-NN-<name>.txt` with `kind: literature`, `author:`, `source:` (a key in
  sources.json → wikisource.texts; add the text there with its revision, then `npm run data:fetch`) and `about:`. Copy
  lines from the fetched page exactly (traditional, as printed), one sentence per line. Only works whose author died
  before 1956 and that were first published before 1931; record each in CONTENT-LICENSE.md. A `{@x}` reading may be a
  CC-CEDICT variant entry or, for one character, a reading pinyin-pro lists (说 yuè); validate accepts the same.
- **Stories**: write `tools/stories/<band>-NN.txt` (format in tools/stories.mjs), then `node tools/stories.mjs`;
  fix whatever tools/reports/stories.md shows (a wrong split → `{/}`, a wrong reading → `{@reading}`, a name →
  `names:` in the header). Session kinds `story`, `dialogue`, `reader-set`, `listening-<mode>`. Stories and sets bump
  the `stories` stat (reading quest/achievements), dialogues `dialogues`.
- Story tokens carry `lv` (the HSK word's band; HSK 7–9 tokens also their gloss): the reader loads only the bands
  a story names and HSK 7–9 on a tap. Don't load every band (2.4 MB) or the index (540 kB) to render a page.
- Shadowing's speech check needs the `speechCheck` setting (off by default: Chrome sends audio to Google).

- **Games** report every attempt through a `RewardSession` (kinds `speed`, `arcade`, `crossword` = the component
  puzzle, `boss`) and bump `games` plus their own stats (speedBest, arcadeBest, crosswords, bosses). Bosses open when a
  unit's lessons are done; records in kv `bosses`; a first win calls `awardCard`. Daily puzzle: kv `puzzle:daily`.
- **Cards**: write `src/data/content/cards/<set>.json` (card-set.schema), `node tools/fill-pinyin.mjs` on it, then
  `node tools/cards.mjs`. Art is drawn by CardFace from `art` (icon, hue, n, deg, shape); never import images.
- **Garden** features read stats keys; the page bumps `gardenLevels` (max) for the gardener achievement.

## How a learning activity plugs in

Same as the Russian app: produce `ExerciseItem`s, render with `<SessionRunner>` (from Phase 3) or call `grade()` and
report every answer through a `RewardSession` (`answer()` per item, `finish()` at the end). Never award XP directly.
When a section ships, add its flag to `src/features.ts` so its quests, achievements and nav item appear.

## Data rules

- A sentence word's reading: a CC-CEDICT compound formed by consecutive words wins over pinyin-pro (教书 jiāo shū),
  except for the grammar words in `GRAMMAR_WORDS` (sentences.mjs), which keep their everyday reading.
- Files tools import from `src/` must use explicit `.ts` import extensions (`allowImportingTsExtensions` is on).
- An article example's "said *…*" note is checked against the sandhi rules.
- A cloze prompt's `py` has `___` where the gap is; validate reads the sentence with `accept[0]` in the gap (any of
  the answer's readings, or all neutral, as in 站起来). A `___` anywhere else is an error.
- validate.mjs checks references: tags, articles, exercise and error ids, lesson words (in the lexicon, not above the
  unit's level).

- Every reading, gloss and measure word comes from CC-CEDICT (the HSK list supplies bands, POS, frequency and the
  candidate readings). Fix data in `tools/overrides.json`, never in generated JSON.
- A sentence ships only if its text is unchanged simplified Tatoeba text, made of HSK words (and names.json), and
  every word's dictionary reading agrees with pinyin-pro in context. Never convert or edit a sentence.
- Anything from a `buildOnly` source must not reach `dist/` (the audit fails). The two Wu word lists also stay out of
  git: read them from tools/raw only; their checks are skipped without the raw files.
- After changing shipped text (UI strings, content, data): `npm run data:fonts`, or the font coverage test fails.
- Data from the two Wu word lists never reaches git or dist, not even their spellings in review notes: only that a
  check failed. Wiktionary's Wugniu ships (CC BY-SA, in `assets/content/` chunks and wu-readings.json).
- Wiktionary Wugniu format: superscript citation tone on a domain's first syllable, subscript on the others, hyphens
  join a sandhi domain (`⁶zaon-he₅`); `parseWiktionaryWugniu` reads it.

## Commands

- `npm run data:fetch && npm run data:ingest`: rebuild all data (a minute plus the 1.2 GB Wiktextract stream).
- `npm run data:fonts`: re-subset the fonts (needs `pip install fonttools brotli`).
- `npm run check`: tool tests + validate + lint (oxlint) + typecheck + vitest. Must pass before a phase is done.
- `npm run build && npm run e2e`: Playwright smoke test at 390 px; page errors and console errors fail it. `npm run e2e:offline`:
  the same app with the network off after the precache is complete (e2e/offline.mjs; helpers in e2e/lib.mjs).
- `npm run e2e:a11y`: axe-core (WCAG 2.1 A/AA) on the main routes in light and dark and every skin, plus touch targets
  (44 px), keyboard reach and answering, reduced motion (e2e/a11y.mjs). A selector shared by two item types must test
  the more specific one first (tone groups before plain choices).
- `npm run e2e:flaky`: first visits where a download fails once (must heal), always (banner or error card, never
  "Loading…" for good, never a blank page) or the address names an unknown id (e2e/flaky.mjs).
- `npm run dev` / `npm run build` (`BASE=/` for root hosting; default base `/Mandarin-Learner/`).
- `node scripts/gen-icons.mjs` after editing `public/favicon.svg`.
- `scripts/strokes-manifest.mjs` (in `npm run build`) writes the gitignored `public/data/strokes-ext.json`, the list of characters whose strokes are runtime-cached.

## Look

Scholar's desk, not a takeaway menu: rice paper with an inline SVG fibre, ink, cinnabar (`red` token = actions and
seals), azurite `accent`. Dark = ink stone. Headings `font-kai`, Chinese body `.zh` (Song), Latin EB Garamond
(Fontsource latin + latin-ext only). Motifs: `<Seal>` (stamps in with `anim-stamp`), `<Card lattice>`, ink-spread
`<Bar>`, vertical titles (`.vertical-title`) as decoration only. Skins: porcelain, ink-wash, palace, bamboo,
shanghai-nights, dunhuang (`[data-skin]` in index.css).

## Gotchas

- A new word's first card is a guess (pretest): a wrong guess isn't counted, so a session of only wrong guesses has no
  summary and returns Home.
- The red envelope animates continuously; Playwright needs `{ force: true }` to click it.
- Heredocs with long scripts can trip the shell safety check; write such scripts with the editor instead.
- `npm run e2e | tail` shows nothing until the end; a check that loops on an item type answerOne can't answer waits
  15 s per item. Long sessions in checks: answer a few items, then End session.

- An effect that sets state (or shows a toast) must not re-run on every render: endless updates starve
  react-router's navigation. Keep app-wide events in module stores (`src/lib/pwa.ts`) and give effects stable deps.
- Chromium's `scrollIntoView()` returns a Promise: never return it from a `useEffect` arrow.
- Vitest caches transforms in `node_modules/.vitest-cache`: a new JSON file under an `import.meta.glob` needs that
  folder deleted.
- Deck-wide reads: `toArray()` (one getAll, or an index range), never `.filter()`/`.each()`/`orderBy().uniqueKeys()`
  over `srs` or `attempts`: a cursor is an event-loop round trip per row, seconds on a phone with a year's data.
  `node e2e/perf-profile.mjs [--session=review] [--cpu] [route…]` seeds such a learner (15k cards, 75k reviews,
  120k attempts) and times routes at 4× CPU throttle, with the IndexedDB rows each one read.
- Downloads: data loaders go through `withRetry` / `once` (src/lib/retry.ts: two retries, a failure never cached); a
  failure that sticks, or any unhandled rejected download, raises the shell's banner (src/lib/loadFailure.ts). Pages
  are `lazyPage(...)` (retried; the ErrorBoundary covers a final failure). A page that loads by id says when the id is
  unknown, never "Loading…" for ever. index.html's inline boot check reloads once (then explains) if the app's own
  files fail; main.tsx sets `__longmenBooted`.
- SessionRunner: moving on (Continue, ✕) waits for the answer's persistence (`pending`): the requeue of a miss and a
  boss's last blow are known only then.
- `npm run data:test` uses a quoted glob (`'tools/tests/*.test.mjs'`); `node --test <dir>` doesn't work on Node 22.

## Working rules (from the brief)

Work in phases; after each: `npm run check` + build + e2e, update CLAUDE.md and PROGRESS.md, commit, push (the
session branch and `main`). Generate first, hand-write second; hand-written Chinese must pass validate.mjs. Never
stub features with "coming soon": hide what isn't built. Flag uncertain content with `"review": true`.

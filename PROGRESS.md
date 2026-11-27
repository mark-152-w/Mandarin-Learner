# Progress

## Status

| Phase | State |
|---|---|
| 1: scaffold and port | **Done** |
| 2: data pipeline, licence audit, fonts, credits | **Done** |
| 3: Unit 0, SRS, Word page, dictionary, tone trainer | **Done** |
| 4: course HSK 1–3, grammar, placement, trainers | Next |
| 5: Shanghainese S0–S2 + validator + review report | |
| 6: reader + listening | |
| 7: games, bosses, cards, garden | |
| 8: HSK 4–6, S3, HSK 7–9 domains, 成语 | |
| 9: polish, offline audit, deploy | |

`npm run check` passes: 12 tool tests, validate (10,969 words, 21,484 sentences, 210 hand-written zh/py pairs, 0 errors,
0 warnings), lint, typecheck, 120 Vitest tests. `npm run build`: precache **9.3 MB** (1,256 files) against the 25 MB
budget; licence audit 0 problems. `npm run e2e`, 7 checks at 390 px, no page or console errors: Home → a Unit 0 lesson
(read, practise, marked done) → review (new words join the deck) → the Word page with its stroke animation and a
dictionary search → the tone trainer to a summary, opening the red envelope → settings export/import → the main pages.

## Phase 3: what's built

The first usable app: Unit 0, flashcard review, the Word page, the dictionary and the tone trainer.

**Grader** (`src/engine/grader.ts`, `pinyinGrade.ts`, 15 tests). Typed pinyin with marks or numbers, `v`/`u:` for ü,
spaces and apostrophes optional, any case; split into syllables with the CC-CEDICT inventory, guided by the expected
answer (so *xian* grades as *xi an* when that's what was asked). The neutral tone accepts 5, 0 or nothing. Sandhi:
3-3, 不 and 一 surface tones are accepted with the rule explained. Diagnoses name the syllable and the tone given
(*the second syllable is hǎo (third tone); you wrote the fourth tone*), a missing tone, a wrong initial (zh/z, ch/q),
a wrong final (-n/-ng, ü/u), a different syllable, or **another reading** of the same characters (长 zhǎng where
cháng is meant). Tone buttons, hanzi picks (carrying look-alike / homophone / same-radical / meaning-neighbour
diagnoses), handwriting (≤ 2 stroke slips pass; more, or *Show me*, fail), tiles, dictation in characters or pinyin.

**Generators and deck.** Meaning, listening, English → characters among homophones and look-alikes (from the
character data: shared parts or the same radical with almost the same strokes), pinyin, tones, writing, a guess
from a sentence for a new word's first card, pair cards for mix-ups. The deck starts each word with its meaning (and
audio with a voice); English → characters, pinyin, tones and writing unlock tier by tier as stability passes 5 days.
One card per word a day, the backlog throttle and leech rescue (with the characters' parts and etymology hints to
build a hook) are ported. Handwriting reviews use `writeRating`.

**Exercise views**: tone buttons with contour glyphs (Chao tone letters) and tone colours; pinyin input with a live
mark preview and tone buttons; a hanzi-writer quiz on a 米字格 grid; hanzi typing for any IME; choice, match,
tiles, find-error, self-graded.

**Word page**: big hanzi, pinyin and audio, every meaning, measure words, other readings, a stroke animation per
character (tap to replay), the character's strokes, radical, how it's built (pictographic, ideographic, or meaning
part + sound part with each part's meaning and reading), other HSK words with the character, the traditional form
(setting), Shanghainese readings from Wiktionary marked *no recording yet*, five examples with tappable words, your
history, mix-ups and memory hook. **Write it** runs a writing session for the word.

**Dictionary**: all 10,969 words by characters, pinyin with or without tones (marks or numbers, spaces optional) or
English. Tap a word in any example sentence to open it.

**Tone trainer** (`/trainer/tones`): single syllables (spoken through an HSK one-character word, tones spread
evenly), all 20 two-syllable pairs in HSK 1–3 words, tone changes in context (surface tones derived by rule from the
dictionary readings), and your weak tones; accuracy per tone and the *heard as* confusion matrix.

**Unit 0, Sounds and strokes** (`content/units/l1-00.json`, six articles in `content/articles/`): pinyin and the hard
contrasts (with audio pairs), the four tones and the neutral tone, tone changes, strokes and stroke order, radicals
and 形声字 (the radical list comes from the data), typing. Drills come from the registry (`src/engine/drills.ts`):
contrasts, tone marks, single syllables, pairs, sandhi, writing, radicals, meaning parts, typing. A checkpoint (80%)
passes the unit, so someone who knows it can test out. Without a voice, every lesson still has items.

**Course and plan**: the course is a hand scroll of units; a unit lists its lessons and checkpoint; a lesson is its
article, then its drills. Home's plan: reviews due → the next lesson → a tone drill → a weak tone. The coverage card
says "about X% of the words in everyday example sentences".

**Data fix found while building.** 我教书 was read *jiào* shū: split into 教 + 书, pinyin-pro's context guess was
one of 教's real readings. Now a run of words that forms a CC-CEDICT compound with a single reading takes that
reading (教书 jiāo shū, 好好 hǎo, 长得 zhǎng, 一打 dá, 有空 kòng, 鞋子 zi): 499 readings changed. Grammar words
(了 着 得 过 都 的 地 会 还) are never changed this way, since 到了 *dào liǎo* "at last" or 穿着 *chuān zhuó* "attire"
would otherwise turn 春天到了 and 她穿着 wrong; I checked samples in every band.

**Validator**: a "said *ní hǎo*" note in an example must be a surface form the sandhi rules allow for its dictionary
reading (proved to fire on a wrong one).

## Phase 2: what's built

**Pipeline** (all Node; Python only for the fonts). `npm run data:fetch` downloads every pinned source into
`tools/raw/` (gitignored) and records size, date and sha256 in `tools/raw/manifest.json`; `npm run data:ingest` runs
ingest → sentences → attribution → wu → font-chars; `npm run data:fonts` re-subsets the fonts. Output is
deterministic (identical hashes on a second run). Reports in `tools/reports/`: `ingest.md`, `sentences.md`,
`wu-sources.md`, `fonts.md`.

**Words** (`src/data/lexicon/L1…L7.json`): all 10,969 HSK 3.0 words (506 · 750 · 953 · 972 · 1,059 · 1,123 ·
5,606). Every reading is CC-CEDICT's, checked against the current export:
- 10,650 words have one genuine reading. For the other 319, the primary reading was chosen by the HSK 2.0 list
  (161; lowest level wins, so 还 is hái) or pinyin-pro (158), and every other genuine reading is kept in `readings`
  with its own senses (长 cháng / zhǎng, 得 de / dé / děi, 为 wèi / wéi).
- The HSK list's numeric pinyin is sometimes tone-marked or unspaced ("yǎnli", "zhe4 shíhòu"): split with the
  syllable inventory. 41 phrases CC-CEDICT doesn't list whole (不太, 帮手) had their readings put together from
  CEDICT's words. No reading is unaccounted for.
- Senses come from today's CC-CEDICT, not the HSK list's copy (which fused 为's two lines). Measure words are
  parsed from CEDICT's `CL:` notes. "erhua variant of X" takes X's senses.
- The gloss is CEDICT's first sense, cleaned ("(pronoun) this" → "this"). About 100 HSK 1–2 words, where CEDICT
  lists an old or etymological sense first (年 "grain", 钱 "coin", 太 "highest"), name the right CEDICT sense in
  `tools/overrides.json`; validate.mjs checks each one exists.

**Characters** (`public/data/chars.json`, a separate LGPL file fetched at runtime): 2,970, all with Make Me a Hanzi
data and stroke files (1,199 in HSK 1–4, precached). 1,683 have Wiktionary Shanghainese readings with tones.

**Syllables** (`src/data/syllables.json`): 422 toneless syllables from CC-CEDICT for splitting typed pinyin, and an
HSK one-character word for 911 syllable+tone pairs, so the tone trainer can speak a character rather than bare pinyin.

**Sentences** (`src/data/sentences/L*.json`): 21,484 of Tatoeba's 89,325 Mandarin sentences (L1 1,889 · L2 2,719 ·
L3 3,221 · L4 2,975 · L5 2,841 · L6 2,286 · L7 5,553); 6,669 HSK words have at least one example.
- Dropped: 39,950 in traditional characters (t2s would change them; nothing is converted), 1,663 with digits or
  Latin letters, 703 too long, 8,277 with a word outside HSK, 9,958 with no English, 7,226 that only repeat words
  that already have 12 examples, and 63 reading conflicts.
- Segmentation is pinyin-aware: a piece counts only if one of its dictionary readings agrees with pinyin-pro's
  reading in context (erhua and CEDICT's "also pr." allowed), so 都会 "metropolis" can't swallow 都 + 会. The
  shipped pinyin is always the dictionary's; the 63 remaining conflicts are almost all pinyin-pro errors
  (相信 xiàng, 参加 shēn) and those sentences are dropped.
- Credits: `public/credits/tatoeba.txt` names the author of all 21,484 sentences and of each translation (1,822
  contributors); a test fails if it's stale. Only 49 sentences have a CC0 translation first: Tatoeba's CC0 export has
  no Mandarin and little English.
- Coverage (`src/data/stats/coverage.json`): the 1,000 most frequent HSK words cover 80% of the word tokens in
  these sentences, 2,000 cover 87%, 5,000 cover 95%. The corpus holds only sentences made of HSK words, which inflates
  the figures, so the UI will say "of the words in everyday example sentences", not "everyday text".

**Shanghainese sources.** Wiktionary (via kaikki.org's Wiktextract dump, streamed and filtered to 16,821 entries with
Shanghai readings) gives Wugniu with each syllable's citation tone and the sandhi domains. The two Rime word lists
are converted to Wugniu by tested rule sets (`tools/lib/wu.mjs`); after conversion yahwe agrees with Wiktionary on
92.9% of shared words and Qian Nairong on 92.7%. The rest are genuine differences (literary vs colloquial readings,
variants) and will flag phrases for review in Phase 5.

**Fonts**: `tools/font-chars.mjs` collects every CJK character in the UI and data (4,564), `tools/fonts.py` subsets
LXGW WenKai and Noto Serif SC into a core subset (UI + HSK 1–4, precached) and an ext subset (loaded through
`unicode-range` only when needed), renames every name field (Longmen Kai, Longmen Song), keeps the copyright
notices and ships the OFL texts. 2.2 MB for all four files, 1.3 MB precached. A test reads the committed fonts'
cmaps and fails on any shipped character they lack; another fails on a reserved name.

**Licence audit** (`tools/licenses-audit.mjs`, the last step of `npm run build`): every file in `dist/` must match a
rule naming its sources, every source an allowed licence, and nothing from a build-only source may ship. It caught
Fontsource's `.woff` fallbacks on its first run. `CONTENT-LICENSE.md` maps every file to its source, changes and
remaining risk.

**Validator** (`tools/validate.mjs`, runs in CI from committed caches): schemas; lexicon consistency (marks ≡
numbers, CEDICT reading, gloss, character entry and stroke file per character); overrides; every sentence
(simplified, spans, readings, credit); and every hand-written zh/py pair in source and content, against a split
into dictionary words with exactly those readings. It caught 状元 zhuàng yuán (written yuan in Phase 1).

## Phase 1: what's built

**Stack**, copied from «Медведь» and renamed: Vite 8, React 19, TypeScript 7, Tailwind 4, Dexie, ts-fsrs,
vite-plugin-pwa (prompted updates, hourly checks), Vitest, oxlint, Playwright. Base path `/Mandarin-Learner/`, database
`longmen`, backup app id `longmen`. CI runs the full check, the build and the smoke test; pushes to `main` deploy to
GitHub Pages.

**Ported unchanged in mechanics** (with their tests): FSRS wrapper, leeches and memory hooks, the fitted forgetting
curve, XP freshness and anti-grind, combos, golden questions, chests by session quality, streaks and freezes, happy
hour, quests (never two on one metric a day), achievements, backup and import, the backup reminder, the update
prompt, relearning, grammar fading, the stats calculations, haptics and the pentatonic sound set.

**Chinese changes**
- SRS directions: `zh-en`, `en-zh`, `audio`, `py`, `tone`, `write`, `wu`, `pair`. New `writeRating()`: no stroke
  mistakes → Good (Easy on a quick mature card), 1–2 → Hard, more or "show me" → Again.
- Item types (schema): choice, choice-reason, listen-choose, tone, pinyin, hanzi-pick, write, tiles, match, cloze,
  measure-word, find-error, dictation, self-graded. XP base values per type; level factors L1 0.8 … L7 2, S1–S3 1–1.5.
- Reward service: the case, stress and ё stats are gone. New: per-syllable tone results (`verdict.tones`) feed
  `tone:<n>` mastery, per-tone counts, a tone confusion matrix and the perfect tone round (20+ tones, no miss);
  `char:<c>` mastery counts each character written from memory once; distinct measure words; 一/不 sandhi tags;
  成语; Shanghainese answers; the 子时 hidden achievement.
- Ranks: 童生 → 秀才 → 举人 → 贡士 → 进士 → 探花 → 榜眼 → 状元. Chests: copper and silver red envelopes, jade and
  gold boxes. Skins: 宣纸 (default), 青花瓷, 水墨, 宫墙, 竹林, 夜上海, 敦煌. 77 achievements, Chinese titles with
  English glosses, Shanghainese ones gated behind the `wu` feature.
- Settings: ruby mode (auto / always / new words / tap / never), tone colours (and on hanzi), traditional toggle,
  pinyin vs handwriting input, the Shanghainese track; IME and Mandarin voice install help per OS.
- TTS picks zh-CN voices first, other Mandarin locales next, never Cantonese; it speaks hanzi.
- `<Zh>` renders ruby per character when the syllable count matches, tone colours per syllable, and tap-to-reveal.

**Look**: rice paper with an inline SVG fibre texture, ink, cinnabar actions and seals, azurite accent; the ink-stone
dark theme. `<Seal>` lays out up to four characters right column first and stamps in; `<Card lattice>` has fretwork
corners; progress bars fill like a brush stroke. Favicon and PWA icons: a cinnabar seal with the Dragon Gate (a 牌坊
with upturned eaves) and the carp leaping it. Fonts so far: EB Garamond (Latin and pinyin); the Chinese fonts are
system fallbacks until the Phase 2 subsets.

**Home** (placeholder): rank card with its seal, streak, today's minutes, the 鲤鱼跳龙门 card explaining the ladder
and the XP rule, shortcuts to Stats and Trophies, quests, the backup nudge. Navigation items appear with their
features; in Phase 1 that's Home and Trophies.

## Decisions

- **Name**: 龙门 stays. (An alternative would be 跃龙 "leaping dragon", but 龙门 names the goal rather than the
  creature, and the gate works as the app's seal.)
- **Pipeline in Node** (`tools/*.mjs`), so `pinyin-pro` and `opencc-js` run in-process and CI needs no Python. Font
  subsetting will use Python fonttools (`tools/fonts.py`), run by hand when shipped text changes; its output is
  committed and a Node test checks coverage.
- **Pinyin convention**: citation tones in all data; sandhi is explained and accepted, never stored.
- **Chest tier ids** stay `common/rare/epic/legendary` (cards and odds use them); only names and art changed.
- **Ranks** start at 秀才 by level 4 (the Russian ladder had 6 ranks to level 40; this has 8 to level 46).
- **Seals** use the traditional layout: two characters read right to left (龙 on the right of 门), four in two
  columns, right column first.
- **The network**: Tatoeba, CC-CEDICT and kaikki.org were blocked by the cloud environment's network policy; the
  hosts `downloads.tatoeba.org`, `www.mdbg.net` and `kaikki.org` were added to the "Mandarin Learner" environment.
  github.com release downloads are still blocked (raw.githubusercontent.com and npm work), so LXGW WenKai will come
  from npm (`lxgw-wenkai-webfont`) or the repo, not a GitHub release.

- **The two Shanghainese word lists are build-time only.** rime-yahwe_zaonhe says its table converts rime-wugniu's
  (GPL-3.0), and both lists credit the same original table makers, so their CC0 label is doubtful. Nothing derived
  from them is shipped or committed; they check hand-written phrases at build time, and that check is skipped in CI.
  Per-character Shanghainese readings ship from Wiktionary (CC BY-SA) instead. **Question for you**: if you'd rather
  treat them as CC0 and ship data from them, or ask their maintainers about the provenance, say so.
- **Gloss senses**: CEDICT's first sense unless `tools/overrides.json` names another (HSK 1–2 reviewed by hand).
- **Build caches** committed in `tools/cache/`: CC-CEDICT readings (3.4 MB) and the Wiktionary Wu index (0.5 MB),
  both CC BY-SA, so the validator runs in CI without the raw downloads. They aren't shipped.
- **Fonts**: LXGW WenKai's OFL grants an extra permission to keep its name in web-only subsets; renamed anyway, as
  briefed. The Song stack falls back to Longmen Kai for the one component glyph Noto Serif SC lacks (𦰩).
- **Shipped pinyin** uses citation tones everywhere; the sentence pinyin is the dictionary's reading of each word.
- **Ruby "auto"** currently shows pinyin everywhere except where a caller hides it; fading by level arrives with the
  course levels in Phase 4.
- **Unit 0 needs a voice for its listening drills**; tone marks, sandhi, writing, radicals and typing work without one.
- **e2e**: the envelope wobbles to invite a tap, so the smoke test clicks it with `force` (Playwright waits for stable
  elements). Failures save `e2e-failure-N.png` (gitignored).

## Review queue

- **HSK 3–9 glosses** use CC-CEDICT's first sense and weren't reviewed by hand; some will be an old or literal sense.
  A quick skim of `src/data/lexicon/L3.json` glosses is the next most useful review; fixes go in
  `tools/overrides.json` (`gloss` must start one of the word's CEDICT senses).
- **Polyphone choices without a second source**: none (every one was settled by the HSK 2.0 list or pinyin-pro),
  but pinyin-pro's 158 choices are listed nowhere for review yet; Phase 3's Word page shows all readings.
- 车上 has the gloss "Car" (from the HSK list; CC-CEDICT doesn't list it). To fix by hand.
- **Unit 0 articles** were written for the app and every pinyin pair is machine-checked; the phonetic descriptions
  (how zh, j, r and ü are made) and the stroke-order rules are standard textbook material, but worth a native
  teacher's read.
- **Sound-contrast explanations** (`CONTRASTS` in drills.ts) are hand-written English; the audio pairs are real words.
- The Shanghainese achievement title 侬好 shows no romanisation until the Wu track exists (Phase 5).

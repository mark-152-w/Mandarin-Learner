# Progress

## Status

| Phase | State |
|---|---|
| 1: scaffold and port | **Done** |
| 2: data pipeline, licence audit, fonts, credits | **Done** |
| 3: Unit 0, SRS, Word page, dictionary, tone trainer | **Done** |
| 4: course HSK 1–3, grammar, placement, trainers | **Done** |
| 5: Shanghainese S0–S2 + validator + review report | **Done** |
| 6: reader + listening | **Done** |
| 7: games, bosses, cards, garden | **Done** |
| 8: HSK 4–6, S3, HSK 7–9 domains, 成语 | **Done** |
| 9: polish, offline audit, deploy | **Done** |

All nine phases are done. `npm run check` passes: 17 tool tests, validate (10,969 words, 21,394 sentences, 5,895
hand-written zh/py pairs, 232 Shanghainese phrases, 0 errors, 0 warnings), lint, typecheck, 164 Vitest tests.
`npm run build`: precache **15.5 MB** (1,388 files) against the 25 MB budget; licence audit 0 problems. Three
browser suites, all at 390 px, all passing:
- `npm run e2e`: 18 checks, no page or console errors.
- `npm run e2e:offline`: 9 checks with the network off.
- `npm run e2e:a11y`: axe-core (WCAG 2.1 A/AA) on 28 routes plus a practice item, in light and dark mode and in all
  six skins, together with touch-target, keyboard and reduced-motion checks.

The site deploys to https://mark-152-w.github.io/Mandarin-Learner/ on every push to `main`.

## After Phase 9: "sometimes it just doesn't load"

Reproduced in a browser (`npm run e2e:flaky`): on a first visit, before the offline copy is complete, one dropped
download (a word list, sentences, a story, the dictionary index, a page) left the page on "Gathering your cards…",
"Loading…", "Tuning…" or "Opening…" for good: the load's promise rejected and nothing caught it. If the app's own
start-up file was the one dropped (also what happens to a page cached from before a deploy), the screen stayed blank.
Unknown ids (an old link to a story, a boss, a trainer mode, a sentence set) spun for ever too. Now:
- every data download and page chunk is retried twice (0.4 s, 1.5 s) and a failure is never cached, so a blip heals
  unseen;
- a failure that sticks shows a banner ("Part of this page didn't download… Try again"), cleared on navigation;
- index.html's inline check reloads once if the start-up files fail, then shows a message with Reload;
- unknown ids say so; a top-level ErrorBoundary wraps the whole shell, not just the pages.
The old build fails 15 of the suite's 18 cases; this one passes all 18 (CI runs it).

## After Phase 9: speed with a year's data, and two session races

Profiled with a seeded heavy learner (`e2e/perf-profile.mjs`: 2,500 words = 15,000 cards, 75,000 reviews, 120,000
attempts) at 4× CPU throttle. The earlier profiling used an empty database, which hid all of this.

| Route | Before | After |
| --- | --- | --- |
| Home | 2.7 s | 0.8 s |
| Review (start) | 3.5 s | 2.1 s |
| Word page | 5.6 s | 0.7–0.9 s |
| Stats | 5.8 s (3.5 s frozen) | 0.5 s (first visit: curve computed in a worker, UI free) |
| Garden | 3.0 s | 0.4–1.1 s |
| 15 review answers | 54,171 card rows walked by cursor, main thread ~85% busy | 0 rows; idle time back to empty-database level |

- **Cursor walks → single reads.** `knownLexemes` (state index), the new-words-today count (one `getAll`, shared with
  the due count; Home's two cards share one read via `deckSnapshot`), Review's next-due (range from now), a word's
  history (`attemptsOf`: `srs:vocab:<word>:` and `srs:pair:` ranges, not every review ever) and `noteConfusion`
  (candidates first, then those in the deck).
- **`recordReview`** recounts known words only when a word newly becomes known (the stat is a high-water mark).
- **Forgetting-curve fit**: `recallAt` without ts-fsrs recomputing the decay factor per call (same values to the bit),
  a golden-section search that reuses its probe (40 passes, not 120): 815 → 440 ms over 75k reviews at 1×. The refit
  after a review session runs in a Web Worker (`memory.worker.ts`, plain IndexedDB) and also stores the /stats curve
  (`memory:report`), so Stats no longer reads the review log.
- **Session races** (SessionRunner): Continue or ✕ tapped before an answer was saved could end the session before a
  missed item was requeued, let a guardian fight go on past the last blow, or (a single-answer session) end with
  nothing counted; a double tap on ✕ or the last Continue skipped the summary and its chest. Moving on now waits for
  the answer's persistence, and a second tap is ignored.

## Phase 9: what's built

**Accessibility** (`e2e/a11y.mjs`, axe-core as a dev dependency only):
- **Contrast.** The tone colours, `--bad`, `--good`, `--gold` and two reds were darkened slightly to reach 4.5:1. A
  `--gold-ink` token is used for gold text. Tone-coloured pinyin on red or gold surfaces now takes the surface's text
  colour. Every skin has proper dark-mode paper and lines (before, dark mode with a skin was unreadable).
- **Accessible names.** These now match the visible text: story words, idiom rows, the home link and the tone buttons.
- **Touch targets.** 44 × 44 px on every control: the header chips, End session, filter chips, play buttons and back
  links. The Stats heatmap is exempt: it is one tab stop with arrow keys and a live region.
- **Keyboard and motion.** Every control on Home and on a practice item is reachable by Tab, with a visible ring, and
  every item type can be answered from the keyboard. With reduced motion nothing animates; the carp-to-dragon now
  respects the in-app motion setting too.

**Offline** (`e2e/offline.mjs`; details below under "Offline: what's cached"):
- **Precache.** Every band is now precached, so an HSK 5–9 lesson works offline from the first install.
- **Strokes.** Stroke files are looked up in a build-time list. A missing one says how to get it, instead of failing.
- **Download for offline** (Settings) saves the HSK 5–9 stroke data (1,771 characters), with progress, cancel and
  the storage estimate, and asks for persistent storage.

**Install and backups.**
- **Install prompt.** Settings has an Install button (Android and desktop) or the Share → Add to Home Screen steps
  (iOS). Home shows a dismissible card after two sessions or a two-day streak.
- **Backups.** The reminder card was checked end to end. The backup file is now `longmen-progress-….json`.

**Performance.** The entry chunk is 358 kB (118 kB gzipped), about two thirds of it React and the router. Every
route settles in about 1 s on a CPU throttled 4×. Two pages loaded far more data than they used, and now don't:
- **Idioms.** The page read all seven lexicon bands (2.4 MB) to find the dictionary's idioms. It now reads
  `src/data/lexicon/idioms.json` (38 kB, written by ingest, checked against the lexicon by a test). Main-thread
  blocking went from 219 ms to 0.
- **Literary texts.** A text loaded the 540 kB search index plus every band its words came from. Story tokens now
  carry their band (`lv`), and HSK 7–9 words carry their gloss, so the 1.2 MB HSK 7–9 band loads only when one of
  those words is tapped. 孔乙己, the longest text, went from 3.5 s to 2.6 s; the rest is rendering ~2,000 tappable
  words.

## Offline: what's cached

Verified by `npm run build && npm run e2e:offline` (serves a copy of `dist/`, loads once online until the service worker holds the whole
precache, then switches the network off and runs: a full HSK 1 lesson (guess, word cards, strokes, article, practice, deck, a review), HSK 5 and
HSK 6 lessons, a literary story, idiom practice, a Shanghainese lesson, word pages, dictionary search, a reload and a deep link). Any page
error, console error or failed request fails it, except the stroke files of HSK 5–9 characters (handled in the UI).

Precache (cached at install, 1,387 files, **15.5 MB**, was 10.5 MB in 1,375 files): the app shell and every lazy page chunk, **all** lexicon and sentence chunks
L1–L7, hand-written content, both font subset pairs (core and ext), `data/chars.json` (+ `strokes-ext.json`, the list of ext characters),
HSK 1–4 strokes (`strokes/core`, 1,199 files), the Shanghainese recording manifest. L5–L7 data and the ext fonts used to be runtime-only, which
meant a learner who installed on HSK 1 and went offline could not open an HSK 5 lesson or see its characters in the right font; they cost 5.3 MB.

| Cache | What | Filled | Size |
| --- | --- | --- | --- |
| `workbox-precache-*` | everything above | at install | 15.5 MB |
| `strokes-ext` | `strokes/ext/<char>.json`, HSK 5–9 characters (1,771) | on first use of a character, or all at once by Settings → "Download for offline" | 5.3 MB when full; `maxEntries` 4000 so a full download never evicts itself |
| `notices` | `.txt` licence and credit files (they skip the navigation fallback) | when opened | 0.9 MB at most (the Tatoeba credits are 0.7 MB) |
| `wu-audio` | native-speaker Shanghainese recordings (none shipped yet) | on first play | n/a |

What isn't offline: stroke order of HSK 5–9 characters until used or downloaded (the animation and the write quiz then show a note and "Skip this
one", not an error); the Wu word lists' recordings; Mandarin speech if the device has only an online voice (Settings marks such voices "(online)");
the licence texts until opened once. `fetchStrokes` reads `strokes-ext.json` to ask for each character in the right folder (offline, a wrong
guess is a network failure that used to stop the search before it reached the cache).
Settings → "Offline and install": the download (progress, cancel, remembered in kv `offline:strokes`, storage estimate, `storage.persist()`), and
an "Install the app" row (`beforeinstallprompt` held in `src/lib/pwa.ts`; installed state; Share → Add to Home Screen on iOS). Home shows an
install card after 2 sessions or a 2-day streak, once (kv `install:dismissed`). The backup reminder (Home, every 14 days after 5 sessions,
"Later" = 7 days) was checked end to end: it appears, snoozes, and clears after "Save a backup".

## Phase 8: what's built

**HSK 4–6 course** (`tools/units.mjs`): 12 units per band (36 units, 229 lessons of about 14 words), every word of
the band in exactly one lesson (tested). Themes by English sense per band (people and character, work, environment,
media… up to law, economy, history, psychology), the rest as "core words" in frequency order. Grammar articles sit on
units 1, 4, 7 and 10 of each band, each with five hand-written exercises:
- HSK 4: 除了…以外, 连…都/也, 即使/哪怕…也 (with 尽管), 不是…而是.
- HSK 5: 不但不…反而, 之所以…是因为, 以…为, 无论/不管…都.
- HSK 6: 与其…不如, 宁可…也不, 非…不可, written-style 之 / 其 / 于 / 以.
The particle trainer has two new modes for them (linked clauses; choices and written style). Achievements hsk-4,
hsk-5, hsk-6 and hsk-7-9 (更上一层楼, 渐入佳境, 融会贯通, 炉火纯青).

**HSK 7–9 by domain**, leaning on generation as the brief allows: 15 units of 5 lessons. Three each for news, business,
academic and literature (the 300 commonest words of each domain, chosen by English sense), and three for 成语 (all 270
dictionary idioms of the band). That is 1,470 of the 5,606 words; the rest are for the deck, the dictionary and the reader.

**成语** (`/idioms`, from Practice): 50 hand-written entries (40 成语, 6 sayings, 4 歇后语), each with its literal
meaning, origin story, classical source where certain, a usage note and examples. Practice mixes a meaning quiz and
complete-the-idiom (one character out of four; the wrong ones never form another idiom or a known variant). It covers
these and the 270 dictionary idioms. Correct answers feed the `idiomsCorrect` achievements.

**Literature shelf** (Reader → Literature, HSK 5–7): ten public-domain texts, the original wording from pinned
Wikisource revisions:
- three Tang poems (静夜思, 春晓, 登鹳雀楼);
- 论语·学而 and the opening of 三国演义;
- Xu Zhimo's 再别康桥 and Zhu Ziqing's 背影;
- Lu Xun's 孔乙己 complete in two parts, and passages from 故乡.

`tools/stories.mjs` checks every line verbatim against the pinned source. It normalises old character forms and
converts with OpenCC, and segments and reads each text like the stories. Every polyphone choice was checked by hand:
classical readings 说 yuè, 鲜 xiǎn, 省 xǐng; colloquial 罢 ba, 么 ma, 打折 "to break". Each text has my translation,
an introduction, glosses in context and questions. Author, dates, edition and source revision are on the page and in
`CONTENT-LICENSE.md`.

**Shanghainese S3** (3 units, 43 phrases, 3 articles):
- at the market, asking the way, visiting someone's home;
- slang and set phrases (拎勿清, 结棍, 老克勒, 拆烂污, 轧闹猛, 开洋荤…);
- sayings (螺蛳壳里做道场, 死蟹一只);
- old Shanghai (石库门, 弄堂, 亭子间, 老虎灶, 黄包车, 生煎馒头…).

Every reading is Wiktionary's, via `tools/fill-wu.mjs`. One saying was dropped because Wiktionary lacks a character's reading (叮).

## Phase 7: what's built

**Games** (`/games`, from the Practice page), every answer graded and reported through the reward service:
- **Speed match**: characters ↔ meaning or characters ↔ pinyin, a minute, wrong pairs cost three seconds, runs score more.
- **Character arcade**: a meaning and four words in characters (homophones and look-alikes, the deck's own
  distractors) against a draining clock; waves of eight, each a second faster; three lives.
- **Component puzzle**: a character's pinyin and meaning, six parts, pick the two it's built from (Make Me a Hanzi's
  decomposition; decoys from characters sharing a part). The explanation says which part gives the meaning and which
  the sound. A **daily** puzzle (the same eight for everyone that day) and a free one.

**Unit guardians** (`/boss/:unit`): each of the 40 units has a gate (关) and its guardian, opened once the unit's
lessons are done. HP grows with the band; a right answer hits, three in a row hit twice as hard, a mistake costs one of
three hearts. The questions are the unit's checkpoint drills plus **revenge** items on the words you got wrong
anywhere in the last two weeks. A first victory earns a card. The portraits are the app's own: symmetric opera-style
masks drawn from each guardian's id (colours after the stage convention: red, black, white, blue, gold…).

**Cards** (`/cards`, from Home): five sets, 60 cards, all original SVG: 十二生肖 (each animal on the zodiac ring at its
place in the cycle), 二十四节气 (the sun drawn at each term's real ecliptic longitude, 立春 at 315°, every 15°),
四大名著 (seals), 上海老建筑 (silhouettes of the Bund, the Peace Hotel, the Customs House, the Garden Bridge, Yu Garden…),
and 成语故事 (eight idioms with their stories). Names carry dictionary pinyin (checked); the blurbs are mine.
`tools/cards.mjs` builds the index the reward service deals from (a chest never holds a card rarer than itself).

**The 园林 garden** (`/garden`, from Home): ten features, five levels each, each fed by one part of the learning:
the pavilion (units), rockery (characters written), pond (words known), koi (tones heard right), bamboo (trainer
sessions), plum blossom (reading), moon gate (Shanghainese), zigzag bridge (reviews), lanterns (streak) and the stone
boat (guardians). One scene drawn from the levels; the garden's name rises from 空地 to 名园.

**状元**: reaching the top rank plays the carp leaping the Dragon Gate and coming down a dragon (static with reduced
motion).

**Left for later**: the 1930s Shanghai text adventure, which the brief says to drop if the budget is short.

## Phase 6: what's built

**Original stories and dialogues** for HSK 1–4: 16 texts (4 per band, 7 of them dialogues), 184 sentences, each
with 3 comprehension questions. I wrote the Chinese and the English; `tools/stories.mjs` does the rest the way the
sentence pipeline does: every token is an HSK word, another CC-CEDICT word (glossed from CC-CEDICT) or a declared
name, and each one's dictionary reading must agree with pinyin-pro in context. Three hints settle what context can't:
`{=gloss}`, `{@jiao1}` (a reading pinyin-pro got wrong, accepted only if it's one of the word's own readings) and `{/}`
(a forced word boundary). The report `tools/reports/stories.md` lists every polyphone choice, every word above the
story's band and every word outside HSK. Writing them caught real errors, now fixed: 四个人 split as 四 + 个人
"individual", 很多重要 as 很 + 多重 + 要, 教 read *jiào* in 我教他 (it's *jiāo*), 我们得 read *de* (it's *děi*), names read
as words (李文 "plum" + "language"). Two poor dictionary glosses surfaced too and are now overrides (咸 *salty*, 张
the measure word). validate.mjs re-checks every token's reading, names against their characters, and the index.

**Reader** (`/reader`): the library by band with "up next"; a story view with tap-to-look-up (pinyin, meaning, band,
sound, the word page, *add to review*), pinyin auto / on / off (auto follows the ruby setting and what the learner
knows), glosses over words outside HSK or above the story's band, English per sentence, and listening sentence by
sentence at 0.6–1.2×. **Sentence sets**: every band's Tatoeba sentences, shortest first, in sets of ten (HSK 1 has
188), each read with audio and a check-yourself quiz of five. Stories and sets count towards the reading quest and
achievements.

**Listening** (`/listening`, also on the Practice hub): dictation (characters or pinyin) and shadowing (self-checked
against the text with pinyin) on short sentences of the learner's band; the voice speed for the whole app; the
tone trainer; and the dialogues, heard with the transcript hidden and with a second voice for the second speaker
(another installed voice, or the same one at a higher pitch). The browser's speech recognition can check shadowing,
but only if turned on in Settings, because Chrome sends the audio to Google.

**Public-domain literary passages** are for HSK 5 and up, so they come with Phase 8.

## Phase 5: what's built

The Shanghainese (上海闲话) track: S0 sounds, S1 survival, S2 grammar differences, taught relative to Mandarin.

**Readings come from data, not memory.** I wrote 189 phrases as characters, English, notes and their Mandarin
equivalents. `tools/fill-wu.mjs` fills each one's Wugniu from Wiktionary (the kaikki.org dump already used for
characters), splitting the phrase into the fewest Wiktionary words. Where Wiktionary lists several readings, a
`pick` names one of them; I only picked where Wikipedia's sourced phrase table shows the reading (伊 *yi*, 伐 *va*,
何里垯 *gha-li-taq*, 仔 *tsy*, 明朝 *min-tsau*, possessive 个 *gheq*). A `seg` hint fixes a wrong split (几|个|人, not
几 + 个人 "individual"). One word Wiktionary lacks (覅) was rephrased, with a note.

**Review checks (brief §10)**, written into each phrase as `review` + `why`, and listed in
`tools/reports/wu-review.md` (phrase | Wugniu | English | why flagged):
- *Wiktionary*: several readings for a word (each such word is listed once in the report, with the phrases using it,
  so the report stays short); a word or a run of 3+ characters that Wiktionary has no entry for, so its tones are
  per character and its sandhi unknown.
- *Both word lists* (yahwe and Qian Nairong, converted to Wugniu): missing or spelled differently. The lists hold
  Shanghainese vocabulary over a base dictionary, so a common word missing from a list (朋友) is checked character by
  character. Nothing from the lists is written out, only that a check failed; their licence is still doubtful.
- *Literary vs colloquial*: the two lists disagree on a word.
- *Author*: six sentences I composed without a source.
91 of 189 phrases are flagged. In CI (no raw lists), validate.mjs recomputes the Wiktionary part and fails if a
`rom` or its notes are stale, checks inline `{{wu:…|…}}` against Wiktionary's readings, and checks the recordings
manifest.

**Sounds and tones.** Six S0 articles: Wugniu, voiced initials, checked syllables and nasal vowels, the five tones,
sandhi, literary and colloquial readings. The tone values and the left-/right-prominent sandhi tables are Xu & Tang
(1988), as tabulated in Wikipedia's *Shanghainese* article, cited in each article and in `src/lib/wugniu.ts`. Every
phrase shows its characters with Wugniu above them, the drawn contour of each sandhi domain with its pitch numbers,
and each syllable's own tone. Wiktionary's own data shows the theory at work: 炒面 is ⁵tshau-mi as a word *fried
noodles* and ⁵tshau ⁶mi as verb + object *fry noodles*.

**Grammar.** Six S2 articles (勿 / 呒没, aspect 辣辣 仔 过 快了 下去, 伐 and question words, comparison, word order and
拨, particles 个 了), after Zhu (2006), Qian (1997), Shen (2016) and Hashimoto (1971) as summarised on Wikipedia.

**Units**: S0 (six lessons), S1 units 1–5 (greetings and pronouns, 是 / 有 / 呒没 / 辣海 and intensifiers, numbers and
money, time and food, places and family), S2 units 1–3. A separate Shanghainese track on the course page and its own
step in the daily plan (session kinds `wu-lesson`, `wu-checkpoint`), shown while the Settings toggle is on.

**Drills** (`src/engine/wu.ts`): meaning; Mandarin → Shanghainese; typing Wugniu (new item type `wugniu`, graded
without tones, with diagnoses for voicing, the glottal stop and aspiration); which tone a syllable has; which contour
a word takes; and which reading a character has in a word (人 *zen* in 人民, *gnin* in 病人), from
`src/data/wu-readings.json`: 12 characters whose readings split across HSK words in Wiktionary. Finished lessons add
their phrases to the deck as `wu` cards, which rotate meaning → from Mandarin → typing.

**Audio, honestly.** No browser or open engine speaks Shanghainese and no licensed syllable set exists, so every phrase
says **no recording yet** and is never read by a Mandarin voice. **Settings → Record Shanghainese** is the helper the
brief asks for: a native speaker records each phrase (MediaRecorder; silence trimmed), takes stay in their own
IndexedDB database, and the export is a zip of WAV files, `manifest.json` and `LICENCE.txt` (speaker, CC BY 4.0 or
CC0). `CONTENT-LICENSE.md` says how to add them; the licence audit maps the audio to a `wu-recordings` source.

**Rewards**: the Shanghainese quest and achievements appear with the `wu` feature; a new one for the first unit;
the dialogue achievement waits for S3 (`wu-dialogues`).

**Fonts**: all Shanghainese characters are in the Kai subset; the Song subset lacks 𠲎, which falls back to Kai.

**Network**: `en.wikipedia.org`, `en.wiktionary.org` and `arxiv.org` were added to the environment (with your
approval) to read the sources; Wikipedia is recorded in `tools/sources.json` as a consulted, build-only reference.

## Phase 4: what's built

The course for HSK 1–3, with grammar, a placement test and three more trainers.

**Units** (`content/units/l{1,2,3}-NN.json`, generated by `tools/units.mjs`): 30 units, 10 per band, plus Unit 0;
185 word lessons teaching all 2,209 HSK 1–3 words, each exactly once and in its own band (a test checks this). A word
goes to a themed unit when its main sense (or a telling character: 饭 茶 车 钱) matches the theme; the rest are dealt
out by frequency, so the commonest words come first. Within a unit, themed words and "core words" make separate
lessons of ~12, ordered by their commonest word. The report `tools/reports/units.md` says why each word is where it is.

**Lessons**: first a guess at four of the new words from real sentences (pretest: a wrong guess costs nothing), then a
card per word (characters, pinyin, sound, meaning, the parts of each character and its etymology hint, a stroke
animation, an example), and the grammar article when the lesson has one; then the drills (meaning, English →
characters, listening, tones, writing, matching, plus the grammar exercises). Finishing a lesson puts its words in the
deck marked `taught`, so their first card is a real question, not another guess. Checkpoints (80%) cover every word of
the unit and the grammar.

**Grammar**: 15 articles (HSK 1: 是/有/在, questions, measure words, word order, 了; HSK 2: 的/地/得, 过 and 着,
comparisons, 是…的, paired patterns; HSK 3: result, direction and potential complements, 把 and 被, paired
conjunctions), each on a fixed unit's first lesson, and 56 hand-written exercises (50 gap fills with distractors that
are wrong in context, 6 word-order tiles). The pinyin in articles and exercises is filled from the dictionary by
`tools/fill-pinyin.mjs` (the sentence pipeline's reader, so 的 de, 得 děi, 还 hái are chosen by context; every
choice between readings is listed in `tools/reports/fill-pinyin.md`). Gap-fill prompts carry pinyin with the gap
blanked, and validate checks the whole sentence with the answer in place. Generated grammar items: 的/地/得 gaps in
Tatoeba sentences (a 的 gap only before a noun or pronoun, since writers often put 的 for 地) and measure words from
CC-CEDICT's classifier notes (个 never offered as a wrong answer).

**Placement** (`/placement`, `src/engine/placement.ts`): a staircase per skill (vocabulary, characters, reading
sentences, grammar), six items each from HSK 2, right → a level up, wrong → down; the result is the median skill
level rounded down. Tests show a learner who knows exactly up to level k is placed at k for every level, and that
every skill has six gradable items at every level. The course marks unstarted units below the placed level **test
out**, the plan skips to the first unit at the placed level, and their checkpoints test out.

**Trainers** (`src/lib/trainers.ts`, data-driven like units): measure words (nouns, in sentences); particles and
grammar (的/地/得, 了/过/着, complements, sentence patterns); characters (look-alikes, sound families such as 青 清 情
晴, radicals and meaning parts, writing). The plan's weak-spot step now sends a weak grammar, measure-word or
character tag to the trainer mode that practises it. A test checks every mode at HSK 1 and HSK 6.

**Ruby "auto"** now fades by level: pinyin over everything at HSK 1–2, over words not yet known at HSK 3–4, tap to
reveal from HSK 5. The level is the placement result or the furthest unit passed, whichever is higher.

**Achievements**: complete HSK 1, 2, 3 (入门, 进步, 登堂入室); "try all four trainers"; 25 distinct measure words
(there are only ~40 common ones, so 50 was out of reach).

**Sentence readings, improved.** The reader is now shared (`tools/lib/reading.mjs`) by the sentence pipeline and
fill-pinyin. Grammar words standing alone get their reading from their neighbours (165 cases: 努力地 de, 我得走 děi,
睡不着 zháo, 到不了 liǎo; 还给 is left out as ambiguous). Among segmentations that agree with the readings, the one
of most frequent words wins (a unigram cost), which fixed splits such as 有时+间 and 一+起来. 21,394 sentences ship.

**Validator**: references between content files (tags, articles, exercise ids, error ids, lesson words in the
lexicon and not above the unit's level), and cloze prompts as whole sentences.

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
  Per-character Shanghainese readings ship from Wiktionary (CC BY-SA) instead. **Decided** (Phase 8): keep it so; the
  lists stay build-time checks and are never shipped, whatever their CC0 label says.
- **Gloss senses**: CEDICT's first sense unless `tools/overrides.json` names another (HSK 1–2 reviewed by hand).
- **Build caches** committed in `tools/cache/`: CC-CEDICT readings (3.4 MB) and the Wiktionary Wu index (0.5 MB),
  both CC BY-SA, so the validator runs in CI without the raw downloads. They aren't shipped.
- **Fonts**: LXGW WenKai's OFL grants an extra permission to keep its name in web-only subsets; renamed anyway, as
  briefed. The Song stack falls back to Longmen Kai for the one component glyph Noto Serif SC lacks (𦰩).
- **Shipped pinyin** uses citation tones everywhere; the sentence pinyin is the dictionary's reading of each word.
- **Ruby "auto"** fades by level (HSK 1–2 always, 3–4 new words, 5+ tap); the level is the placement result or the
  furthest unit passed.
- **Units are generated** (`tools/units.mjs`) rather than hand-picked: every band word is taught once, themes where
  the senses say so, frequency order otherwise. Hand-written unit summaries survive a regeneration.
- **Lesson words skip the deck's guess**: the lesson already opens with a pretest guess and an introduction card.
- **Placement grammar** above HSK 3 uses generated 的/地/得 gaps from that level's sentences: the hand-written grammar
  stops at HSK 3 until Phase 8.
- **Unit 0 needs a voice for its listening drills**; tone marks, sandhi, writing, radicals and typing work without one.
- **Shanghainese readings** are Wiktionary's, word by word; a phrase's sentence-level intonation isn't modelled.
  Unit titles in Shanghainese carry `wu: true` and no pinyin (fill-pinyin would otherwise give them a Mandarin reading).
- **Typed Wugniu** is graded without tones: typing tone numbers is optional, because the tones of a phrase depend on
  sandhi and Wiktionary's notation, and the tone and sandhi drills test them separately.
- **e2e**: the envelope wobbles to invite a tap, so the smoke test clicks it with `force` (Playwright waits for stable
  elements). Failures save `e2e-failure-N.png` (gitignored).

## Review queue

- **A real phone**: the browser suites emulate a 390 px phone in Chromium. Installing on an actual Android phone and an
  iPhone (and an airplane-mode lesson there) is still worth doing once; iOS Safari has no install prompt and its own
  storage limits.

- **Phase 8 hand-written content** is all `review: true`:
  - the 12 grammar articles and their 60 exercises (I checked every distractor is ungrammatical in its sentence; a
    teacher should still read the 无论 and 即使 items);
  - the 50 idioms (least sure of: the sources given for 叶公好龙, 杯弓蛇影, 名落孙山, 入木三分, and the register of
    the 歇后语 examples);
  - the S3 phrases (`tools/reports/wu-review.md`);
  - the literary translations and notes.
- **HSK 4–6 themes** are thinner than HSK 1–3: abstract vocabulary matches few theme words, so 30–60% of each unit is
  "core words". A few words land in odd units (总统, 战争).
- **Regenerating HSK 1–3**: `node tools/units.mjs` now writes `l3-01…06` with different word placement from the
  committed files (the lexicon moved since Phase 4). Restore them with `git checkout src/data/content/units/l3-0[1-6].json`
  after a run until someone decides which to keep.
- **Dictionary idiom glosses** used by the idiom quiz are CC-CEDICT's and sometimes odd (层出不穷 "breeding like
  flies"); literal and over-long senses are filtered, but not every gloss was audited.

- **Card blurbs** (`src/data/content/cards/*.json`): the novels', Old Shanghai's and the idioms' texts are from my own
  knowledge and carry `review: true` (shown as "not yet checked by a second reader"); the dates of the solar terms
  are the usual approximate ones.

- **The 16 stories and dialogues** (`tools/stories/*.txt`): written for the app; readings machine-checked, but the
  Chinese deserves a native speaker's read for naturalness (and the HSK 1 stories use a few HSK 2–3 words, listed in
  `tools/reports/stories.md` and glossed in the reader).

- **Shanghainese: everything in `tools/reports/wu-review.md`** (91 of 189 phrases). Worth a native speaker's hour:
  the multi-reading words table first (我 ngu, 个 geq/gheq, 大 du/da…), then the phrases. Recordings by the same
  speaker would remove the biggest limitation (Settings → Record Shanghainese).
- **Shanghainese articles** follow Wikipedia's summaries of the published sources; the sandhi section's claim about
  phrases between words, and the descriptions of murmur and of 伊讲, deserve a specialist's read.
- **The wu-readings drill** relies on Wiktionary's word readings (e.g. 家人 *zen*, 长大 *du*): a native speaker
  should confirm the 12 characters' examples.

- **Grammar articles and exercises** (`content/articles/g-*.json`, `content/exercises/grammar.json`): written for the
  app; the pinyin is machine-filled and checked, the explanations and the choice of wrong answers deserve a teacher's
  read. Distractors were chosen to be wrong in context (with the English); I removed ones that were also grammatical
  (我有学生, 贵很多, 放到桌子上).
- **Unit themes at HSK 2–3 are thin**: the regular expressions over English senses find few themed words there, so
  most lessons are "core words" in frequency order. Better themes need a topic list per word.
- **Polyphone choices in hand-written text**: `tools/reports/fill-pinyin.md` lists every one (88 in the exercises).
- 初次穿着 would be read chuān zhe; as a noun ("attire") it is chuān zhuó. No shipped sentence has it, but the
  grammar-word rule can't tell the noun use.
- Some glosses seen while building units are poor: 被 "quilt", 老板 "Robam (brand)", 所 "actually". They want
  `tools/overrides.json` entries (part of the HSK 3+ gloss review below).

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

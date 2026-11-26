# 龙门 (Lóngmén): specification

A condensed version of the original brief, with the decisions taken while building. `PROGRESS.md` tracks status;
`CLAUDE.md` holds architecture and conventions. Where this file and the brief disagree, this file records the decision.

## Product

An offline PWA that takes an English-speaking beginner (assumed: systematic, has learned languages before) through
HSK 3.0 bands 1–9 (~11,000 words) in **simplified** characters, plus a parallel **Shanghainese (上海闲话)** track
taught relative to Mandarin. No runtime API calls: all content is static data; progress lives in IndexedDB.
Rewards only ever pay for real recall (the freshness rule of the Russian app's `xp.ts`, kept exactly).

The name 龙门 comes from 鲤鱼跳龙门 (the carp that leaps the Dragon Gate becomes a dragon).

## Ground rules

1. **No pinyin, tone, character, gloss, stroke or Wu reading from memory.** Data comes from the pinned datasets;
   hand-written content is checked token by token by `tools/validate.mjs`. Anything unverifiable is
   `"review": true` and listed in `tools/reports/review.md` (Wu: `tools/reports/wu-review.md`).
2. Simplified is canonical (ids, search, typed answers, stroke practice). Traditional is a display toggle.
3. Offline first. Precache budget ≤ 25 MB raw. Fonts are subset at build time.
4. Every shipped data file maps to a source in `tools/sources.json` with an allowed licence; `tools/licenses-audit.mjs`
   fails the build otherwise. Allowed: PD, CC0, MIT/BSD/Apache, CC BY, CC BY-SA, OFL, LGPL data, Arphic PL.
   Rejected: NC, ND, no licence, "used with permission" of a third party.
5. Every phase ends green on `npm run check` + the Playwright smoke test at 390 px with no console errors, with
   `CLAUDE.md` and `PROGRESS.md` updated, a commit, and a push.

## Levels

Internal keys `L1`–`L7` (HSK 3.0 bands 1–6; `L7` = bands 7–9), shown as "HSK 1" … "HSK 7–9". Shanghainese `S1`–`S3`.
Unit 0 (sounds and strokes) is `L1` unit 0; Shanghainese S0 (sounds) is `S1` unit 0.

| Band | Words (`new-N` tags) |
|---|---|
| 1 | 506 |
| 2 | 750 |
| 3 | 953 |
| 4 | 972 |
| 5 | 1059 |
| 6 | 1123 |
| 7–9 | 5606 |

## Data model (JSON Schema in `schemas/` is the source of truth; `npm run gen:types`)

- **word**: `id` (simplified; a second HSK entry with the same characters gets `:2`), `hanzi`, `trad`, `pinyin`
  (marks, syllables space-separated), `num` (numeric), `level`, `pos[]`, `freq`, `gloss` (≤ 40 chars), `meanings[]`,
  `classifiers[]`, `chars[]`.
- **char**: `c`, `pinyin[]`, `def`, `decomp` (IDS), `radical`, `etym {type, hint, semantic, phonetic}`, `strokes`,
  `wu[] {r, note}`, `inWords[]`.
- **sentence**: `id: "t:<tatoeba>"`, `zh`, `py`, `en[]`, `lv`, `w: [[start, end, wordId], …]`.
- unit, lesson, grammar article, exercise item, story, wu-phrase: shaped like the Russian schemas.

## SRS directions

`zh-en`, `en-zh`, `audio`, `py`, `tone`, `write`, `wu`, plus `pair` (confusions). A word starts with `zh-en` and
`audio`; the others unlock in order as the previous direction's stability passes `UNLOCK_STABILITY` (the Russian
deck's rule), so the deck doesn't explode. `wu` cards belong to Shanghainese phrases.

## Item types

`choice`, `choice-reason`, `listen-choose`, `tone`, `pinyin`, `hanzi-pick`, `write`, `tiles`, `match`, `cloze`,
`measure-word`, `find-error`, `dictation`, `self-graded`.

## Grader

Pure `(item, response, ctx) → Verdict`. Pinyin: NFC; marks ≡ numbers; `ü`/`v`/`u:`; spaces, apostrophes and case
ignored; neutral tone accepts `5`, `0` or none. Diagnoses `pinyin.wrong-tone` (which syllable, which tone),
`pinyin.missing-tone`, `pinyin.wrong-initial`, `pinyin.wrong-final`, `pinyin.sandhi` (surface tones accepted, with the
rule explained). Polyphones use the word reading. A wrong hanzi pick is `hanzi.look-alike`, `hanzi.homophone`,
`hanzi.same-radical` or `hanzi.meaning-neighbour`, which feeds confusion pair cards. Handwriting: 0 mistakes →
Good/Easy, 1–2 → Hard, more or "show me" → Again.

## Look

A scholar's desk: 宣纸 paper (inline SVG fibre noise), 墨 ink and ink-wash greys, 朱砂 cinnabar for actions and
seals, a 石青 azurite accent. Dark theme "ink stone". Kai headings (LXGW WenKai subset, renamed "Longmen Kai"), Song
body Chinese (Noto Serif SC subset), EB Garamond Latin. Seal stamps, lattice borders, hand-scroll course path,
ink-spread progress bars. Tone colours (on by default) never carry information alone: the tone marks/contours do.

Tone colours (chosen for deuteranopia/protanopia separation and ≥ 4.5:1 on paper):
T1 azure `#1f5fa8`, T2 green `#1b7a55`, T3 amber-brown `#a65a00`, T4 plum `#9c2f7a`, neutral grey.

## Rewards

Ported unchanged in mechanics (combos ×2/×3/×5, golden questions, chests by quality, streak freezes, happy hour,
quests that never repeat a metric on one day, hidden achievements, cards, garden, levels). Reskinned: ranks are
the imperial examination ladder 童生 → 秀才 → 举人 → 贡士 → 进士 → 探花 → 榜眼 → 状元; chests are 红包 tiers
copper / silver / jade / gold (internal ids stay `common/rare/epic/legendary`); the town becomes a Suzhou garden.

## Decisions (beyond the brief)

- **Tooling.** The data pipeline is Node (`tools/*.mjs`), so `pinyin-pro` and `opencc-js` run in-process and CI
  needs no Python. The one exception is font subsetting, which uses Python `fonttools` (`tools/fonts.py`, run by
  hand when shipped text changes; its output is committed). A Node test checks the committed fonts' cmaps cover all
  shipped text.
- **UI pinyin.** Chinese UI labels (ranks, chests, achievements) carry `zh` and `py` in the source; `validate.mjs`
  scans `src/` for `zh`/`py` pairs and checks each against the dictionary readings, like the Russian validator's
  stress scan.
- **Word id** is the simplified form; `lex` fields in the database (attempts, SRS cards) hold word ids.
- **Database** is a fresh Dexie database `longmen` at version 1 (with the `lex` index the Russian app added in v2).
- Remaining decisions are logged in `PROGRESS.md` → Decisions.

## Phases

1. Scaffold and port. 2. Data pipeline (+ licence audit, fonts, credits). 3. Unit 0, SRS, Word page, dictionary,
tone trainer. 4. Course HSK 1–3 (+ grammar, placement, measure-word, particle and character trainers).
5. Shanghainese S0–S2 with its validator and review report. 6. Reader + listening. 7. Games, bosses, cards, garden.
8. HSK 4–6, S3, HSK 7–9 domain units, 成语. 9. Polish, offline audit, deploy.

If budget runs short, cut volume from phase 8 before quality from phases 4–5.

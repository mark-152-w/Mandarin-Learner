# Progress

## Status

| Phase | State |
|---|---|
| 1: scaffold and port | **Done** |
| 2: data pipeline, licence audit, fonts, credits | Next |
| 3: Unit 0, SRS, Word page, dictionary, tone trainer | |
| 4: course HSK 1–3, grammar, placement, trainers | |
| 5: Shanghainese S0–S2 + validator + review report | |
| 6: reader + listening | |
| 7: games, bosses, cards, garden | |
| 8: HSK 4–6, S3, HSK 7–9 domains, 成语 | |
| 9: polish, offline audit, deploy | |

`npm run check` passes: 3 tool tests, validate (2 files, 0 errors), lint, typecheck, 77 Vitest tests.
`npm run build`: precache 27 files, 0.7 MB. `npm run e2e`: 3 checks at 390 px, no page or console errors.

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

## Review queue

- **UI pinyin not yet machine-checked**: the ranks, chest names, skins, achievement titles and the Settings preview
  were written with pinyin that validate.mjs will check against CC-CEDICT once the dictionary is ingested (Phase 2).
  Until then they are unverified. In particular 秀才 (xiù cai) and 状元 (zhuàng yuan) were written with neutral
  second syllables; the dictionary decides.
- The Shanghainese achievement title 侬好 shows no romanisation until the Wu data is in (Phase 5).

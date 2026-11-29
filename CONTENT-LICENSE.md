# Content and data licences

龙门's **code** is MIT (`LICENSE`): everything under `src/`, `scripts/`, `tools/` and `e2e/` that isn't data. Each
**data** file stays under the licence of the source it comes from, listed below with what was changed. The app may be
sold later, so every source shipped allows commercial use; nothing non-commercial (NC), no-derivatives (ND),
unlicensed or "used with permission" ships. `tools/licenses-audit.mjs` checks every file of the built site against
these sources at the end of `npm run build`, and fails the build otherwise. Pinned versions are in
`tools/sources.json`; dated downloads are recorded with their sha256 in `tools/raw/manifest.json` when fetched.

## Shipped data

| Files | Source | Licence | Changes |
|---|---|---|---|
| `src/data/lexicon/*.json` (words, bands, pinyin, parts of speech, frequency) | [Complete HSK Vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) @ `7ac65bf` | MIT | HSK 3.0 bands kept; readings normalised; malformed numeric pinyin repaired |
| the same files: glosses, meanings, measure words, readings, traditional forms | [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), export of 2026-11-26 | **CC BY-SA 4.0** | senses split and de-duplicated; a short gloss chosen per word (`tools/overrides.json` picks among CEDICT's own senses for about 100 HSK 1–2 words); "erhua variant of X" resolved to X's senses |
| `src/data/syllables.json` (pinyin syllable inventory, one-character example per syllable+tone) | CC-CEDICT, HSK list | CC BY-SA 4.0 | derived lists |
| `src/data/sentences/*.json`, `src/data/names.json` | [Tatoeba](https://tatoeba.org), export of 2026-11-21 | **CC BY 2.0 FR** (some English translations CC0) | sentences selected, **text unchanged**; pinyin (from the dictionary) and word boundaries added |
| `src/data/stats/coverage.json` | derived from the Tatoeba sentences and the HSK list | CC BY 2.0 FR | word-token counts |
| `public/data/chars.json` (decomposition, radical, etymology) | [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) `dictionary.txt` @ `bddc96d` | **LGPL-3.0** | only the 2,970 characters HSK words use; fields renamed. A separate data file, loaded at runtime, so it can be replaced without rebuilding the app. Licence texts: `public/data/LGPL-3.0.txt`, `GPL-3.0.txt` (the LGPL is a set of permissions on top of the GPL), and Make Me a Hanzi's notice `makemeahanzi-COPYING.txt`. Its own sources (Unihan, CJKlib) are permissively licensed |
| the same file: `wu` (Shanghainese readings of characters) | [Wiktionary](https://en.wiktionary.org) via [Wiktextract / kaikki.org](https://kaikki.org/dictionary/Chinese/), dump of 2026-10-30 | **CC BY-SA 4.0** (and GFDL) | only Shanghai Wugniu readings; credit: Wiktionary contributors |
| `src/data/content/stories/*.json` (original stories and dialogues) | written for the app; pinyin and glosses of words outside HSK from CC-CEDICT | **CC BY-SA 4.0** | segmented and read by `tools/stories.mjs` |
| `src/data/content/wu/*.json` (Shanghainese phrases): the Wugniu | [Wiktionary](https://en.wiktionary.org) (as above) | **CC BY-SA 4.0** | each phrase's romanisation is Wiktionary's, word by word (`tools/fill-wu.mjs`); the characters, English, notes and Mandarin equivalents are written for the app. Review flags record which checks failed against the two build-only word lists; nothing from those lists is written out |
| `src/data/wu-readings.json` | Wiktionary | **CC BY-SA 4.0** | characters with several Shanghainese readings, each in HSK words (for the reading drill) |
| Shanghainese articles (`content/articles/s0-*`, `s2-*`), `src/lib/wugniu.ts` tone tables | facts from Xu & Tang (1988), Zhu (2006), Qian (1997), Shen (2016), via Wikipedia's *Shanghainese* article (CC BY-SA 4.0, consulted, `buildOnly`) | written for the app | the sources are cited in each article; no text is copied |
| `public/strokes/**` | [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) 2.0.1, derived from Make Me a Hanzi's `graphics.txt` and Arphic's fonts | **Arphic Public License** | the 2,970 HSK characters, files copied unchanged; licence: `public/strokes/ARPHICPL.TXT`. Credit: Arphic Technology and Make Me a Hanzi |
| `src/fonts/longmen-kai-*.woff2` | [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) @ `f4cc16f` | **SIL OFL 1.1** | subset to the characters the app shows and renamed "Longmen Kai" in every name field: the OFL reserves the names 霞鹜, 霞鶩, 落霞孤鹜, 落霞孤鶩 and LXGW. Copyright notice kept; licence: `public/fonts/OFL-LongmenKai.txt` |
| `src/fonts/longmen-song-*.woff2` | [Noto Serif SC](https://github.com/notofonts/noto-cjk) @ `f8d1575` | **SIL OFL 1.1** (no Reserved Font Name) | subset and renamed "Longmen Song"; copyright kept; licence: `public/fonts/OFL-LongmenSong.txt` |
| EB Garamond (latin and latin-ext subsets, via npm `@fontsource/eb-garamond`) | The EB Garamond Project Authors | SIL OFL 1.1 (no Reserved Font Name) | unchanged |
| `public/credits/tatoeba.txt` | generated | — | the author of every shipped sentence and translation |

**Share-alike.** The word data derives from CC-CEDICT, so the lexicon files are released under CC BY-SA 4.0 with
attribution: anyone may reuse them on the same terms. That doesn't extend to the app's code, which stays MIT, and it
doesn't stop the app being sold.

**The HSK list** was OCR'd from the Ministry of Education's syllabus 《国际中文教育中文水平等级标准》 (GF 0025-2021).
A list of words is mostly fact, so the risk is low; the syllabus is credited anyway.

**Tatoeba.** Most sentences are CC BY 2.0 FR, but Tatoeba says some carry other licences, and its exports don't list
a licence per sentence. So: every shipped sentence's author (and each translation's) is credited by name; English
translations from the CC0 export are preferred where a sentence has one; and no sentence's text was edited (there is
no traditional → simplified conversion: a sentence in traditional characters is dropped), in case any is ND. No
Mandarin sentence is in Tatoeba's CC0 export. The remaining risk is a sentence whose author chose a licence other than
CC BY without the export saying so; any such sentence can be removed by id.

## Used to build, not shipped

| Source | Licence | Use |
|---|---|---|
| [hsk-vocabulary](https://github.com/clem109/hsk-vocabulary) (HSK 2.0 list with pinyin) | MIT | a vote on which CC-CEDICT reading of a polyphonic HSK word is primary |
| [rime-yahwe_zaonhe](https://github.com/wugniu/rime-yahwe_zaonhe), [shanghaineseromanization](https://github.com/Cathaylaboratory/shanghaineseromanization) | labelled CC0 1.0, provenance doubtful (below) | build-time checks of hand-written Shanghainese |
| [pinyin-pro](https://github.com/zh-lx/pinyin-pro), [opencc-js](https://github.com/nk2028/opencc-js) | MIT | context readings to check sentence pinyin; the simplified-only test |

**The two Shanghainese word lists.** Both repos carry a CC0 dedication, but rime-yahwe_zaonhe's README says its
table is a conversion of `wugniu_lopha.dict.yaml` from [rime/rime-wugniu](https://github.com/rime/rime-wugniu), which
is GPL-3.0, and both lists credit the same original table makers (上海閒話abc, 吳語越音). A converter can't
dedicate to the public domain data it doesn't own. So nothing derived from these lists is shipped or committed:
they're read from `tools/raw/` at build time to check that a hand-written phrase's words exist and how their
syllables are spelled, and that check is skipped where the raw files aren't present (CI). Per-character Shanghainese
readings ship from Wiktionary instead.

## Not used, by decision

- ZaonheIn's readings table and its 681 syllable recordings (`yuanhao-chen-nyoeghau/ZaonheIn`): the repo is MIT, but
  its acknowledgements say the readings come from 吳語學堂 (wugniu.com) and the audio is used with personal
  permission from 飛德. That permission doesn't pass to anyone else. If written permission from wugniu.com is obtained
  later, record it here.
- NGLI/rime-wugniu_zaonhe (no licence), rime/rime-wugniu (GPL-3.0), wugniu.com data (no licence), the Speech Accent
  Archive (non-commercial).

## Literary texts (public domain)

`src/data/content/stories/lit-*.json`, built by `tools/stories.mjs` from `tools/stories/lit-*.txt`. Each text is in the
public domain **in both the UK and the US**: the author died before 1956 (UK: life + 70 years) **and** the work was first
published before 1931 (US: 95 years from publication). The text is the original, never a modern annotated, abridged or
simplified-character edition. It comes from Wikisource, at the pinned revision below, where it is transcribed from the
edition named. `tools/stories.mjs` checks that every line occurs verbatim in that revision. It converts the old
character forms 靑 淸 楡 輭 囘 偸 儍 煑 汚 嬾 鄕 揑 to the standard ones, then converts the text to simplified
characters with OpenCC. It also turns corner brackets into curly quotes. The translations, introductions, glosses and
questions are the app's own (CC BY-SA 4.0).

| File | Work | Author (died) | First published | Edition transcribed | Source (Wikisource revision) |
|---|---|---|---|---|---|
| `lit-01-jingyesi` | 靜夜思 | Li Bai 李白 (762) | Tang dynasty | 《唐詩三百首》 (1763) | [靜夜思, rev. 13721771](https://zh.wikisource.org/w/index.php?oldid=13721771) |
| `lit-02-chunxiao` | 春曉 | Meng Haoran 孟浩然 (740) | Tang dynasty | 《孟浩然集》 (四部叢刊) | [春曉 (孟浩然), rev. 11123475](https://zh.wikisource.org/w/index.php?oldid=11123475) |
| `lit-03-guanquelou` | 登鸛雀樓 | Wang Zhihuan 王之渙 (742) | Tang dynasty | 《御定全唐詩》 (1705) | [登鸛雀樓 (王之渙), rev. 12807586](https://zh.wikisource.org/w/index.php?oldid=12807586) |
| `lit-04-kangqiao` | 再別康橋 | Xu Zhimo 徐志摩 (1931) | 《新月》 1.10, 10 Dec 1928 | 《猛虎集》 (1932 reprint), one line in its 1928 form (below) | [再別康橋, rev. 10034898](https://zh.wikisource.org/w/index.php?oldid=10034898) |
| `lit-05-beiying` | 背影 | Zhu Ziqing 朱自清 (1948) | 《文學週報》 no. 200, 22 Nov 1925 | the first printing | [背影, rev. 2570094](https://zh.wikisource.org/w/index.php?oldid=2570094) |
| `lit-06-kongyiji-1`, `-2` | 孔乙己 (whole story) | Lu Xun 魯迅 (1936) | 《新青年》 6.4, 1919 | 《魯迅全集》 vol. 1 (1938), an unannotated reprint | [孔乙己, rev. 2605389](https://zh.wikisource.org/w/index.php?oldid=2605389) |
| `lit-08-guxiang` | 故鄉 (passages) | Lu Xun 魯迅 (1936) | 《新青年》 9.1, May 1921 | 《魯迅全集》 vol. 1 (1938) | [故鄉, rev. 2570945](https://zh.wikisource.org/w/index.php?oldid=2570945) |
| `lit-09-lunyu` | 論語·學而 (1.1, 1.3, 1.4) | the disciples of Confucius | Warring States | the received text (punctuation modern, as in every printing) | [論語/學而第一, rev. 12807585](https://zh.wikisource.org/w/index.php?oldid=12807585) |
| `lit-10-sanguo` | 三國演義, ch. 1 (opening lyric and first paragraph) | Luo Guanzhong 羅貫中 (c. 1400); Mao Zonggang's edition | 1679 (Mao edition) | the received Mao text | [三國演義/第001回, rev. 2583915](https://zh.wikisource.org/w/index.php?oldid=2583915) |

**再別康橋.** The poem was first printed in 《新月》 in December 1928; the collection 《猛虎集》 (August 1931) changed
one character, and Wikisource notes it. The app uses the 1928 reading 輭泥生的靑荇 (marked `{~上}` in the source
file), so every word shipped was published before 1931. Xu Zhimo died in 1931, so the poem is also out of copyright in
the UK.

## Hand-written content

Course content written for the app (grammar explanations, stories, dialogues, Shanghainese phrases, card texts) is
CC BY-SA 4.0, like the dictionary data it builds on.

## Shanghainese recordings

None yet. No browser or open speech engine speaks Shanghainese, and no openly licensed syllable set was found, so
every phrase shows "no recording yet" and is never read by a Mandarin voice. Recordings come from a native speaker
through the app's own helper (Settings → Record Shanghainese): it exports WAV files, `manifest.json` and a
`LICENCE.txt` with the speaker's name and chosen licence (CC BY 4.0 or CC0). To add them: copy the files to
`public/wu/phrases/`, merge the manifest entries into `public/wu/phrases/manifest.json`, add a `wu-recordings` entry
to `tools/sources.json` naming the speaker and licence, and list them below with the date of the permission.
validate.mjs checks every manifest entry; the licence audit maps the audio files to `wu-recordings`.

| Recordings | Speaker | Licence | Date |
|---|---|---|---|
| (none yet) | | | |

# Content and data licences

- **Code** (everything under `src/`, `scripts/`, `tools/`, `e2e/` that isn't data): MIT, see `LICENSE`.
- **Data and content**: each file under its source's licence. The full map, with every source's pinned version,
  the changes made to it and the remaining risks, is written in Phase 2 when the data is ingested.

Planned sources and their licences (see `tools/sources.json`):

| Source | Licence | Used for |
|---|---|---|
| complete-hsk-vocabulary (HSK 3.0 list) | MIT | words, levels, pinyin, POS, frequency, classifiers |
| CC-CEDICT | CC BY-SA 4.0 | glosses, meanings, readings outside HSK |
| Make Me a Hanzi `dictionary.txt` | LGPL-3.0 | character decomposition, radical, etymology |
| hanzi-writer-data | Arphic Public License | stroke order |
| Tatoeba | CC BY 2.0 FR | example sentences |
| rime-yahwe_zaonhe, shanghaineseromanization | CC0 1.0 | Shanghainese word lists |
| Wiktionary via kaikki.org | CC BY-SA 4.0 + GFDL | Shanghainese tones |
| EB Garamond (Fontsource) | SIL OFL 1.1, no Reserved Font Name | Latin and pinyin text |

Not used, by decision: ZaonheIn's readings and syllable audio (permission was personal to that project),
rime-wugniu_zaonhe (no licence), rime-wugniu (GPL-3.0), wugniu.com data, the Speech Accent Archive (non-commercial).

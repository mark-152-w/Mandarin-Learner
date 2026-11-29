// What the idiom trainer needs from the lexicon, so it needn't load every band (2.4 MB): the HSK words with a CC-CEDICT
// sense marked "(idiom)" (not a second entry such as 书:2), and the ids of all words of four or more characters (a
// wrong option in complete-the-idiom must never spell one). Written by tools/ingest.mjs to
// src/data/lexicon/idioms.json; src/engine/idioms.test.ts checks it is in step with the lexicon.
/** @param {{id: string, hanzi: string, pinyin: string, level: string, meanings: string[]}[]} words */
export const idiomRows = (words) => ({
  idioms: words.filter((w) => w.id === w.hanzi && w.meanings.some((m) => m.includes('(idiom)'))).map((w) => [w.id, w.pinyin, w.level, w.meanings]),
  long: words.filter((w) => w.id === w.hanzi && [...w.hanzi].length >= 4).map((w) => w.id),
})

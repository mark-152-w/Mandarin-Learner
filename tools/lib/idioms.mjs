// The dictionary's idioms: HSK words (not a second entry such as 书:2) with a CC-CEDICT sense marked "(idiom)".
// Written by tools/ingest.mjs to src/data/lexicon/idioms.json; src/engine/idioms.test.ts checks it is in step.
/** @param {{id: string, hanzi: string, pinyin: string, level: string, meanings: string[]}[]} words */
export const idiomRows = (words) =>
  words.filter((w) => w.id === w.hanzi && w.meanings.some((m) => m.includes('(idiom)'))).map((w) => [w.id, w.pinyin, w.level, w.meanings])

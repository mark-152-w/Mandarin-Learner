// Types for tools/lib/idioms.mjs (imported by src/engine/idioms.test.ts).
export function idiomRows(words: readonly { id: string; hanzi: string; pinyin: string; level: string; meanings: readonly string[] }[]): {
  idioms: [string, string, string, string[]][]
  long: string[]
}

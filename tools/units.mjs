// HSK 1–3 course units from the word lists: `node tools/units.mjs`, then `node tools/fill-pinyin.mjs` for the titles.
// Every word of a band is taught in exactly one lesson of that band. Words go to a themed unit when one of their
// English senses (or a telling character) matches the theme; the rest are dealt out by frequency, so the commonest
// words come first. Lessons are ~12 words in frequency order. Grammar articles sit on fixed units, and their
// hand-written exercises (by tag) join that lesson and the unit checkpoint. Report: tools/reports/units.md.
import { readFileSync, writeFileSync } from 'node:fs'

const LESSON_SIZE = 12
const THEMES = [
  {
    key: 'people',
    words: /\b(father|mother|mama|ma|dad|papa|brother|sister|son|daughter|child|children|family|friend|boyfriend|girlfriend|man|woman|men|women|person|people|grandfather|grandma|grandmother|grandpa|husband|wife|uncle|aunt|mister|mr|miss|lady|guest|neighbou?r|name|everybody|baby|old man|relatives?|colleague|classmate)\b/i,
  },
  { key: 'time', pos: /^(m|t|qt|mq)$/, words: /\b(hundred|thousand|zero|half|year|month|week|day|hour|minute|o'clock|morning|afternoon|evening|noon|night|today|tomorrow|yesterday|date|birthday|calendar|weekend|holiday|festival|quarter|moment|o'clock)\b/i },
  { key: 'food', chars: /[饭吃喝菜茶奶肉蛋果饿饱面米酒汤鱼糖饺咖啡渴甜辣酸]/, words: /\b(eat|drink|rice|meal|tea|milk|water|meat|egg|fruit|vegetable|bread|restaurant|hungry|full|cup|glass|bowl|tasty|delicious|cook|noodles?|dumplings?|apple|sweet|sour|spicy|salty|beer|wine|coffee|fish|chicken|sugar|soup|breakfast|lunch|dinner|menu|chopsticks|thirsty)\b/i },
  { key: 'places', pos: /^(f|s)$/, words: /\b(left|east|west|south|north|inside|outside|middle|place|downstairs|upstairs|map|road|street|city|town|village|country|park|building|floor|near|far|corner|around|between|center|centre|abroad)\b/i },
  { key: 'school', words: /\b(school|student|teacher|class|lesson|exam|examination|learn|study|read|write|book|character|university|college|library|homework|knowledge|page|question|answer|test|dictionary|pen|pencil|paper|grade|explain|practice|practise|language|chinese|english|word|sentence|mathematics|history|culture|science)\b/i },
  { key: 'work', chars: /[钱买卖店价]/, words: /\b(work|job|money|buy|sell|store|shop|mall|yuan|expensive|cheap|price|ticket|company|office|worker|boss|business|pay|salary|bank|customer|manager|meeting|card|credit|cost|dollar|market|supermarket|goods|product)\b/i },
  { key: 'home', words: /\b(home|house|room|bed|door|table|desk|chair|sleep|wash|clothes|wear|get up|kitchen|television|tv|computer|telephone|phone|cell phone|window|light|key|bag|box|cup|clean|dirty|bathroom|shower|bath|shoes|hat|trousers|skirt|lamp|refrigerator|air conditioning)\b/i },
  { key: 'travel', chars: /[车飞机船站]/, words: /\b(car|train|airplane|aeroplane|plane|airport|bus|station|drive|fly|travel|trip|hotel|taxi|bicycle|bike|subway|ship|boat|passport|luggage|suitcase|tour|tourist|visit|arrive|leave|depart)\b/i },
  { key: 'body', words: /\b(body|hand|mouth|eye|eyes|head|ear|nose|face|foot|feet|leg|arm|hair|heart|tooth|teeth|ill|illness|disease|doctor|hospital|sick|tired|happy|glad|angry|sad|afraid|love|like|laugh|cry|smile|pain|hurt|medicine|health|healthy|cold|fever|worry|feel|feeling)\b/i },
  { key: 'free', words: /\b(weather|rain|wind|snow|cold|hot|warm|cool|mountain|tree|flower|grass|sky|sun|moon|star|sea|river|lake|sing|song|movie|film|ball|play|game|music|dance|swim|sport|run|photo|picture|draw|animal|dog|cat|bird|horse|spring|summer|autumn|winter|season|cloud|hobby|guitar|piano|football|basketball)\b/i },
]
const TITLES = {
  L1: [
    ['People and family', '家人', 'Who people are: names, family, friends'],
    ['Numbers and dates', '数字和时间', 'Counting, the time, days, months and years'],
    ['Eating and drinking', '吃和喝', 'Food, drink and meals'],
    ['Where things are', '在哪儿', 'Places, directions and positions'],
    ['At school', '学校', 'Studying, books and classes'],
    ['Shopping and money', '买东西', 'Buying things, prices and work'],
    ['At home', '在家', 'Rooms, things at home, the daily routine'],
    ['Getting around', '出行', 'Cars, trains, planes and the road'],
    ['Body and feelings', '身体', 'The body, health and how you feel'],
    ['Weather and free time', '天气', 'Weather, nature, songs and films'],
  ],
  L2: [
    ['Friends and family', '朋友和家人', 'The people around you'],
    ['Time and plans', '时间', 'When things happen and how often'],
    ['At the restaurant', '在饭店', 'Ordering, tastes and dishes'],
    ['In town', '城市', 'Getting about a city'],
    ['Studying', '学习', 'Lessons, exams and languages'],
    ['Work', '工作', 'Jobs, offices and money'],
    ['Daily life', '生活', 'Home, clothes and everyday jobs'],
    ['Travel', '旅游', 'Trips, tickets and hotels'],
    ['Health', '健康', 'Feeling ill, getting better, feelings'],
    ['Hobbies and nature', '爱好', 'Sport, music, seasons and animals'],
  ],
  L3: [
    ['Relationships', '关系', 'Family, friends and the people you meet'],
    ['Schedules', '安排', 'Arranging time, dates and plans'],
    ['Cooking and tastes', '做饭', 'Cooking, flavours and ingredients'],
    ['City and country', '城市和农村', 'Places, buildings and directions'],
    ['Learning and ideas', '知识', 'School, knowledge and thinking'],
    ['Jobs and business', '公司', 'Companies, work and buying'],
    ['Home life', '家庭', 'The house and everyday life'],
    ['Journeys', '旅行', 'Transport and travel'],
    ['Health and emotions', '感情', 'The body, health and feelings'],
    ['Nature and culture', '自然', 'Nature, weather, sport and the arts'],
  ],
}
// unit number → grammar article (on the unit's first lesson; its exercises join that lesson and the checkpoint)
const GRAMMAR = {
  L1: { 1: 'g-shi', 2: 'g-measure', 4: 'g-questions', 6: 'g-order', 8: 'g-le' },
  L2: { 1: 'g-de', 3: 'g-compare', 5: 'g-guo-zhe', 7: 'g-shi-de', 9: 'g-patterns' },
  L3: { 1: 'g-result', 3: 'g-direction', 5: 'g-potential', 7: 'g-ba-bei', 9: 'g-conj' },
}
// generated grammar drills that go with an article
const GRAMMAR_GENERATORS = { 'g-measure': [{ generator: 'mw', count: 4 }], 'g-de': [{ generator: 'de-cloze', count: 4 }] }

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))
const articles = new Map(['g-shi', 'g-measure', 'g-questions', 'g-order', 'g-le', 'g-de', 'g-compare', 'g-guo-zhe', 'g-shi-de', 'g-patterns', 'g-result', 'g-direction', 'g-potential', 'g-ba-bei', 'g-conj'].map((id) => [id, readJson(`src/data/content/articles/${id}.json`)]))
const exercises = readJson('src/data/content/exercises/grammar.json').items
const itemsFor = (article) => exercises.filter((x) => x.tags.some((t) => articles.get(article).tags.includes(t))).map((x) => x.id)

const report = ['# Course units (HSK 1–3)', '', 'Generated by tools/units.mjs. Theme = why a word is in its unit (`·` = dealt out by frequency).', '']
for (const level of ['L1', 'L2', 'L3']) {
  const words = readJson(`src/data/lexicon/${level}.json`).words.toSorted((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9))
  const n = TITLES[level].length
  const target = Math.ceil(words.length / n)
  const units = Array.from({ length: n }, () => [])
  const why = new Map()
  const rest = []
  for (const w of words) {
    // the main sense only, without its bracketed notes: later senses and notes drag words into odd themes
    const senses = [...new Set([w.gloss, w.meanings[0] ?? ''])].map((m) => m.replace(/\([^)]*\)/g, ''))
    const t = THEMES.findIndex((th) => senses.some((m) => th.words.test(m)) || (th.chars && th.chars.test(w.id)) || (th.pos && th.pos.test(w.pos[0] ?? '')))
    if (t >= 0 && units[t].length < target) {
      units[t].push(w)
      why.set(w.id, THEMES[t].key)
    } else rest.push(w)
  }
  // the rest, commonest first, fill the units in order
  for (const w of rest) {
    const u = units.findIndex((x) => x.length < target)
    units[u === -1 ? n - 1 : u].push(w)
    why.set(w.id, '·')
  }
  report.push(`## ${level}`, '')
  units.forEach((ws, i) => {
    const num = i + 1
    const id = `${level.toLowerCase()}-${String(num).padStart(2, '0')}`
    const [title, zh, theme] = TITLES[level][i]
    ws.sort((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9))
    const grammar = GRAMMAR[level][num]
    // themed words and core (frequency) words make separate lessons, in order of their commonest word
    const chunks = (list, label) => {
      const count = Math.max(1, Math.round(list.length / LESSON_SIZE))
      const size = Math.ceil(list.length / count)
      return Array.from({ length: count }, (_, k) => list.slice(k * size, (k + 1) * size)).filter((c) => c.length).map((c) => ({ label, words: c }))
    }
    const groups = [...chunks(ws.filter((w) => why.get(w.id) !== '·'), title), ...chunks(ws.filter((w) => why.get(w.id) === '·'), 'Core words')]
      .filter((g) => g.words.length)
      .sort((a, b) => (a.words[0].freq ?? 1e9) - (b.words[0].freq ?? 1e9))
    // a short leftover merges into its neighbour
    for (let k = groups.length - 1; k > 0; k--) if (groups[k].words.length < 5) groups[k - 1].words.push(...groups.splice(k, 1)[0].words)
    const lessons = groups.map((g, k) => {
      const lw = g.words.map((w) => w.id)
      const drills = [
        { generator: 'meaning', count: 6 },
        { generator: 'en-zh', count: 4 },
        { generator: 'listen', count: 3 },
        { generator: 'tone-words', count: 2 },
        { generator: 'write', count: 2 },
        { generator: 'match' },
      ]
      const lesson = { id: `${id}-${k + 1}`, title: `${g.label}: ${lw.slice(0, 3).join('、')}…`, words: lw, drills }
      if (k === 0 && grammar) {
        lesson.title = articles.get(grammar).title
        lesson.article = grammar
        lesson.drills = [...(GRAMMAR_GENERATORS[grammar] ?? []), { items: itemsFor(grammar) }, ...drills]
      }
      return lesson
    })
    const count = lessons.length
    const checkpoint = [
      { generator: 'meaning', count: 6 },
      { generator: 'en-zh', count: 5 },
      { generator: 'listen', count: 3 },
      { generator: 'tone-words', count: 2 },
      ...(grammar ? [...(GRAMMAR_GENERATORS[grammar] ?? []).map((g) => ({ ...g, count: 2 })), { items: itemsFor(grammar).slice(0, 4) }] : []),
    ]
    const unit = { $schema: '../../../../schemas/unit.schema.json', id, level, number: num, title, zh, theme, lessons, checkpoint }
    const file = `src/data/content/units/${id}.json`
    let old
    try {
      old = readJson(file)
    } catch {
      old = null
    }
    // keep hand-filled fields (py, summary) across regenerations
    if (old?.py && old.zh === zh) unit.py = old.py
    if (old?.summary) unit.summary = old.summary
    const ordered = { $schema: unit.$schema, id, level, number: num, title, zh, ...(unit.py ? { py: unit.py } : {}), theme, ...(unit.summary ? { summary: unit.summary } : {}), lessons, checkpoint }
    writeFileSync(file, JSON.stringify(ordered, null, 2) + '\n')
    report.push(`### ${id} ${title} (${ws.length} words, ${count} lessons${grammar ? `, ${grammar}` : ''})`, '', ws.map((w) => `${w.id} ${w.gloss} (${why.get(w.id)})`).join(' · '), '')
  })
}
writeFileSync('tools/reports/units.md', report.join('\n'))
console.log('units: written; report in tools/reports/units.md')

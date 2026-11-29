// HSK 1–6 and 7–9 course units from the word lists: `node tools/units.mjs`, then `node tools/fill-pinyin.mjs` for the titles.
// Every word of an HSK 1–6 band is taught in exactly one lesson of that band (HSK 7–9: the commonest words of five
// domains, see the end of this file). Words go to a themed unit when one of their
// English senses (or a telling character) matches the theme; the rest are dealt out by frequency, so the commonest
// words come first. Lessons are ~12 words in frequency order. Grammar articles sit on fixed units, and their
// hand-written exercises (by tag) join that lesson and the unit checkpoint. Report: tools/reports/units.md.
import { readFileSync, writeFileSync } from 'node:fs'

const LESSON_SIZE = 12
// HSK 4–6: lessons of ~14 words, 12 units per band, themes that fall through to the next matching unit with room
const ADV_LESSON_SIZE = 14
/** 'a b* c d' → a word-start regex: a trailing * lets the word run on (econom* → economy, economic). */
const re = (s) => new RegExp(`\\b(${s.trim().split(/\s+/).map((t) => (t.endsWith('*') ? `${t.slice(0, -1)}\\w*` : t)).join('|')})\\b`, 'i')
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

const TITLES_ADV = {
  L4: [
    ['People and character', '人物', 'Who people are and what they are like'],
    ['Work life', '工作', 'Jobs, colleagues and the office'],
    ['The environment', '环境', 'Nature, pollution and the weather'],
    ['Media', '媒体', 'News, television and the internet'],
    ['Health', '健康', 'The body, illness and keeping fit'],
    ['Money', '金钱', 'Spending, saving and prices'],
    ['Emotions', '情绪', 'Moods, worries and what moves you'],
    ['Travel problems', '旅途', 'Delays, tickets and getting lost'],
    ['Education', '教育', 'Schools, degrees and exams'],
    ['Society', '社会', 'The public, rules and communities'],
    ['Technology', '科技', 'Machines, devices and the net'],
    ['Culture', '文化', 'Art, tradition and history'],
  ],
  L5: [
    ['Relationships', '人际关系', 'How people get along'],
    ['Careers', '职业', 'Skills, ambition and management'],
    ['The economy', '经济', 'Trade, markets and growth'],
    ['Law and order', '法律', 'Rules, crime and rights'],
    ['Science and technology', '科学', 'Research, machines and method'],
    ['History', '历史', 'Dynasties, eras and traditions'],
    ['The arts', '艺术', 'Painting, music and literature'],
    ['Politics', '政治', 'Government, parties and power'],
    ['The mind', '心理', 'Thought, habit and decisions'],
    ['Nature', '自然', 'Animals, plants and the planet'],
    ['Communication', '交流', 'Media, speech and information'],
    ['Body and daily life', '生活', 'Health, food, home and clothes'],
  ],
  L6: [
    ['Ideas', '思想', 'Concepts, principles and values'],
    ['Finance', '金融', 'Capital, markets and risk'],
    ['Justice', '司法', 'Courts, crime and punishment'],
    ['Engineering', '工程', 'Science, structures and systems'],
    ['Civilisation', '文明', 'Empires, wars and heritage'],
    ['Literature', '文学', 'Writing, style and imagination'],
    ['Diplomacy', '外交', 'States, treaties and foreign affairs'],
    ['Mind and body', '身心', 'Behaviour, instinct, illness and the body'],
    ['Ecology', '生态', 'Resources, climate and farming'],
    ['Language', '语言', 'Words, rhetoric and expression'],
    ['Institutions', '制度', 'Systems, welfare and society'],
    ['Security', '安全', 'Defence, danger and conflict'],
  ],
}
// one regex per unit, in unit order; the first matching unit with room takes the word
const THEMES_ADV = {
  L4: [
    'character personality honest generous polite rude lazy brave humble modest patient stubborn kind kindly clever smart stupid foolish selfish friendly serious careful careless cautious diligent hardworking quiet lively cheerful optimistic confident mature naive gentle strict flexible reliable trustworthy virtue moral manner* temper habit* attitude attractive handsome elegant fashionable talkative shy sincere brother* sister* wife husband couple uncle aunt grandson granddaughter bride bridegroom lady man woman young friend* relative* neighbo* child children youth baby friendly shy sincere hero secret',
    'work job employ* career colleague* boss staff manage* resume salary wage* overtime retire* hire profession* occupation task* project* department responsib* office business company enterprise factory worker* labor labour duty promot* resign interview negotiat* cooperat* collaborat* schedule deadline efficien* meeting branch customer* client* agent apply application contract* secretary accountant career occupation hire employ salary resume interview president premier chairperson',
    'environment* pollut* nature natural protect* resource* energy waste climate forest* ecolog* earth planet animal* plant* tree* flower* grass recycl* weather sunshine wind rain snow fog storm flood drought ocean sea river lake mountain island desert soil species wild oxygen carbon air water garbage rubbish green ecosystem umbrella lightning thunder season* spring summer autumn winter cold damp dark moist plastic coal fuel gasoline petrol melon corn pine leaf leaves',
    'news media newspaper magazine television tv radio broadcast* reporter* advert* internet website online film movie program* celebrity publish* article* channel journalist* editor audience video photo* camera entertain* comedy show performance actor actress singer concert theat* drama information blog chat record* stage poster diary song* cartoon animated lens image* camera screen lyric* comics script photo* picture* mirror',
    'health healthy body medic* doctor hospital illness ill disease diet exercise* sleep* injur* treat nurse surgery virus patient* symptom* pain* ache fever cough blood bone stomach heart lung throat tooth teeth skin muscle weight fat thin slim nutrition vitamin pregnan* fitness pill cure recover* infect* allerg* dizzy sweat breath* hygiene tear* head mouth chest organ* stature height weight digest* smoke* smoking tooth toothbrush brush* sweat',
    'money pay* price* bank cost* spend* save* rich poor profit* tax* loan* budget insur* bill cash fee fees fund* invest* financ* wealth* debt owe borrow lend bargain discount expens* cheap afford income purchase credit deposit account currency exchange dollar yuan stock market economic* economy bankrupt* property interest loan* free gold goods supply import* export* sell* purchase* shopping',
    'emotion* feeling* feel worry worried nervous regret* proud jealous upset disappoint* moved touching satisf* embarrass* lonely surpris* excit* happy sad angry anger fear afraid scared love hate anxious anxiety depress* pity sympath* grateful pleased glad joy* sorrow grief shame ashamed hope disgust* bored boring annoy* frighten* panic calm relax* tense pressure mood sigh cry laugh smile tears courage confidence misunderstand* doubt* complain* hint trust intimate lonely sigh startled embarrass* patient',
    'travel* flight* delay* lost luggage passport visa customs ticket* hotel reserv* traffic jam accident* tour* scenery scenic cancel* airport plane aircraft airline railway subway station bus taxi vehicle driver drive road route map journey trip vacation holiday sightseeing destination abroad overseas border ship boat port board* gate queue parking platform railway station bus subway escalator elevator stair* luggage suitcase umbrella bar hotel street building',
    'education educat* school* study studies universit* college exam* degree major teach* graduat* course* scholarship knowledge learn* academic test* student* teacher* professor principal class* lesson* homework textbook grade* score subject discipline diploma lecture campus dormitory essay vocabulary grammar language* translat* pronounc* paper thesis lecture exam* vocabulary letter alphabet read reading examination dictionary',
    'society social public law* rule* citizen* community right* rights population government crime* police court judge lawyer illegal legal regulat* policy politic* nation* country state official* organi* equal* system relation* volunteer charity welfare poverty class president premier chairperson county government law* judge lawyer soldier* war enemy army fight* military debate complaint* rule* resident*',
    'technolog* computer* software machine* electric* electronic* device* battery phone mobile data program* invent* digital engineer* equipment robot signal network screen button switch install* download* file click password laser satellite rocket space scientific science experiment* research* instrument* tool* appliance power charge wire cable modern automatic machine* robot refrigerator charger charge* wire electric* fan air-conditioner alarm clock repair* maintenance install* intelligent smart',
    'cultur* tradition* art artist* history histor* custom* festival* literat* music* paint* museum poem poetry ancient religio* heritage dynasty emperor temple novel story legend myth* opera calligraphy dance folk classical civili* belief worship ritual ceremon* wedding funeral spirit god ghost tomb palace garden architect* sculpt* craft poet* poem fairy tale* tales calendar tofu festival custom* wedding bride tradition* history ancient dynasty CE jade',
  ],
  L5: [
    'relationship* friend* marry married marriage couple neighbo* family parent* elder* generation* youth young community social gather* party invite guest* respect help support share care trust contact* people person lover affection client* club adviser assistant friend* lover romantic hug embrace greet* congratulate* comfort* polite',
    'career job employ* manage* profession* promot* colleague* work* staff recruit* train* skill* talent* ability achievement* ambition* competition compete* efficien* leader* team boss duty role post position client* employ* resign merge* boss chairman assistant adviser consultant bureau executive agreement implement* organi* group',
    'econom* trade market* financ* invest* price* profit* bank tax* consum* product* supply demand industr* business enterprise cost* budget currency growth wealth* income capital sell buy fund* loan* debt owe property asset* compensat* price* loss merge* stock* currency warehouse cost* afford',
    'law* legal crime criminal police court judge lawyer illegal rule* regulat* right* prison arrest* punish* violat* evidence case* sue contract* obey safety security order justice fair* cheat steal kill* murder* poison conflict warn* prison arrest* steal rob* bullet shoot* evidence clue trail suspect* fire* firefighting',
    'science scientific research* experiment* theory physic* chemi* biolog* mathemat* formula element atom data analy* method* discover* invent* technolog* material* structure* measure* prove* proof molecule scientist satellite space rocket robot spaceship experiment* laborator* diagnos* evaluat* inspect* test* logic mode* system* technolog* machine* engine* motor start* accelerat* launch* signal wire* wave radio',
    'history histor* ancient dynasty emperor tradition* war revolution era age century* period past legacy heritage empire ruler reign relic* archaeolog* memory monument museum ancestor* empire dynasty champion ruler heritage',
    'art* artist* paint* music* poem poetry literat* novel writer author film theat* dance sculpt* design* aesthetic* beauty performance stage show entertain* fashion photograph* culture taste style creative* imagin* piano guitar song* lyric* drama script comic* cartoon tragedy idol actor* actress* director film movie video photograph* shoot* paint* decorat* humor* imag*',
    'politic* government state nation* official* party election* vote democra* policy president minister leader* power authority administrat* reform* congress military army peace diplomat* international foreign sovereign public bureau chief central group military army secret* soldier* spy conflict* fighter*',
    'mind psycholog* mental thought* think* conscious* attitude emotion* feel* behavio* motivation desire* intention* personality habit* remember* forget* attention concentrat* confidence pressure stress* anxiety worry decision* choice doubt* belief* suspicion imagination dream* spirit wisdom idea* opinion view understand* hesitat* nervous patient* proud sad shock* despair* desire* dream* lonely fear* hate* stubborn envy* sensitive romantic confident',
    'nature natural environment* ecolog* animal* plant* forest* ocean climate weather earth planet species landscape mountain* river resource* pollut* disaster* earthquake flood* drought creature* wild seed* agricult* farm* crop* harvest snake tiger rabbit rat bear animal* insect* bird* fish* flower* seed* vegetable* fruit* weather mountain* river* island* sea* ocean* forest* tree* rain* snow* storm* flood* fire*',
    'communicat* media news report* broadcast* information message* publish* advertis* internet network speech speak express* discuss* debate conversation dialogue language* translat* write text article* comment opinion announce* declare notice propaganda video channel frequency edit* sign* register* search* browse* inquir* ask* speak* talk* voice* sound* noise* listen* hear* announce* broadcast* dialogue',
    'technolog* equipment machine* machinery device* software computer* system* digital electric* modern industr* factory material* production produce* manufactur* engineer* tool* construct* build* energy power fuel skin stomach ear* nose* brain* muscle* shoulder* hand* hands* body* sleep* virus injection vomit disease* ill* medic* hospital* diagnos* kitchen bedroom restaurant cake bread vegetables drink* pot clothes clothing dress* wear* garment* tableware',
  ],
  L6: [
    'philosoph* idea* thought* concept* principle* theory logic* reason* truth belief* value* ideal* spirit* wisdom essence abstract meaning significance notion doctrine faith moral* ethic* virtue conscience existence reality phenomen* conscious* logic* reason* truth moral* virtue conscious* attitude premise criterion concept* sense meaning*',
    'financ* econom* invest* stock* market* capital* fund* bank* currency trade profit* debt tax* asset* inflation commerce business enterprise monopol* industr* revenue income deficit budget auction bid loan* insur* credit shareholder firm account* price* cost* debt loan* brand* profit* earn* afford* expense* property asset* fund* bank* stock* currency tax*',
    'law* legal justice court* judg* crime criminal prison* trial sentence evidence rights violat* punish* witness prosecut* lawsuit sue contract* regulat* statute illegal authority jurisdiction corrupt* bribe* fraud theft steal rob* kidnap* murder victim murderer thief kill* case* arrest* guilty innocent supervis* monitor* police detective investigat*',
    'science scientific engineer* technolog* physic* chemi* biolog* molecule atom cell* gene* organism laborator* experiment* research* material* mechanic* structure* machinery electric* energy nuclear radiat* satellite aerospace computer* digital software program* data algorithm measure* calculat* formula equation geometr* mathemat* statistic* theor* rocket spaceship helicopter satellite screen instrument* equipment* cement pipe* tubing line* track platform factory machine* mechanical device* electric* voltage radio signal engine* motor',
    'history histor* ancient dynasty emperor civili* empire* war revolution era century colonial feudal monarch* ancestor* relic* archaeolog* heritage tradition* conquer* invade* rebel* reform* legacy epoch period king queen prince princess palace religion church god paradise heaven hero* soldier* navy army air-force cannon arrow sword war* battle* ancient ceremony Buddha worship* ancestor*',
    'literat* novel poem poetry essay prose writer author art artist* paint* sculpt* music* compos* drama theat* opera aesthetic* style creative* imagin* masterpiece classic* rhetoric* metaphor narrat* plot dance song* lyric* poet* poem* novel* drama actor* stage film movie perform* theat* fashion designer design* music* painting* artist* idol audience applause',
    'politic* government diplomat* ambassador embassy treaty sovereign* nation* state party election* vote democra* policy president minister congress parliament regime administrat* bureaucra* international foreign alliance negotiat* sanction* republic socialis* capitalis* ideolog* communis* citizen* ambassador embassy nation* state* leader* president minister government* citizen* city* resident* foreign* alliance diplomat* policy* sovereign* negotiat* agreement*',
    'psycholog* mental behavio* emotion* mood personality instinct* motivation desire attitude subconscious nerve* brain mind stress* anxiety depress* trauma obsess* impulse habit* attention perception temperament inner self ego confidence frustrat* illusion disease* patient* symptom* blood heart lung liver vein wound pain bacteri* flu virus medic* surgery drug* cure* recuperat* recover* nerve* brain organ* skin bone* health* body* physical mental*',
    'ecolog* environment* ecosystem species climate pollut* resource* conserv* biodivers* wildlife forest* ocean marine extinct* habitat organic agricult* farm* crop* irrigat* soil mineral* geolog* earthquake volcan* glacier atmosphere ozone greenhouse emission* sustainab* renewable drought famine fertili* island port harbour harbor field soil mud water* sea* ocean* river* mountain* forest* animal* pet* plant* weather climate',
    'language linguist* word* speech express* communicat* dialect vocabulary grammar translat* text term phrase rhetoric* statement declare* announce* propaganda broadcast* publicity advertis* media journal* press slogan quote* citation pronounc* accent literal oral verbal interpret* argu* debate persuad* discuss* chat message* leave quote* lyric* letter* sentence* grammar* comment* respond* response mention* call* speak* talk* say* tell* reply* inquir* ask* consult* announce* voice*',
    'institution* system* organi* association union committee council bureau agency ministry administration welfare insurance pension public community social class status hierarch* poverty inequal* unemploy* immigr* population urban rural charity volunteer donat* regulation* custom* etiquette city town residen* household citizen* public community urban housing home* residence file* archive* union committee team* organisation organization organi* staff headquarters post* supervis* manage* coordinate* regulat*',
    'military army soldier* troops weapon* war battle* fight* attack* defen* enemy* invade* terror* security safety danger* threat* risk* crisis disaster* emergency rescue violence violent conflict* dispute hostil* blockade surrender victory defeat peace bomb* missile gun shoot* kill* death casualt* explosion explode* bomb* gun* weapon* rescue* save* accident* fire* flood* disaster* damage* injur* defend* resist* protest* fight* attack* guard* alarm',
  ],
}
for (const k of Object.keys(THEMES_ADV)) THEMES_ADV[k] = THEMES_ADV[k].map((t) => ({ key: t.split(' ')[0].replace('*', ''), words: re(t) }))
// unit number → grammar article (on the unit's first lesson; its exercises join that lesson and the checkpoint)
const GRAMMAR = {
  L1: { 1: 'g-shi', 2: 'g-measure', 4: 'g-questions', 6: 'g-order', 8: 'g-le' },
  L2: { 1: 'g-de', 3: 'g-compare', 5: 'g-guo-zhe', 7: 'g-shi-de', 9: 'g-patterns' },
  L3: { 1: 'g-result', 3: 'g-direction', 5: 'g-potential', 7: 'g-ba-bei', 9: 'g-conj' },
  L4: { 1: 'g-chu', 4: 'g-lian', 7: 'g-jishi', 10: 'g-bushi' },
  L5: { 1: 'g-fan', 4: 'g-zhisuo', 7: 'g-yiwei', 10: 'g-wulun' },
  L6: { 1: 'g-yuqi', 4: 'g-ningke', 7: 'g-fei', 10: 'g-shumian' },
}
// generated grammar drills that go with an article
const GRAMMAR_GENERATORS = { 'g-measure': [{ generator: 'mw', count: 4 }], 'g-de': [{ generator: 'de-cloze', count: 4 }] }

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))
const articles = new Map([...new Set(Object.values(GRAMMAR).flatMap((g) => Object.values(g)))].map((id) => [id, readJson(`src/data/content/articles/${id}.json`)]))
const exercises = readJson('src/data/content/exercises/grammar.json').items
const itemsFor = (article) => exercises.filter((x) => x.tags.some((t) => articles.get(article).tags.includes(t))).map((x) => x.id)

const report = ['# Course units (HSK 1–6, 7–9)', '', 'Generated by tools/units.mjs. Theme = why a word is in its unit (`~` = a later sense fits; `·` = dealt out by frequency).', '']
for (const level of ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']) {
  const adv = level >= 'L4'
  const themes = adv ? THEMES_ADV[level] : THEMES
  const titles = adv ? TITLES_ADV[level] : TITLES[level]
  const lessonSize = adv ? ADV_LESSON_SIZE : LESSON_SIZE
  const words = readJson(`src/data/lexicon/${level}.json`).words.toSorted((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9))
  const n = titles.length
  const target = Math.ceil(words.length / n)
  const units = Array.from({ length: n }, () => [])
  const why = new Map()
  const rest = []
  for (const w of words) {
    // the main sense only, without its bracketed notes: later senses and notes drag words into odd themes
    const senses = [...new Set([w.gloss, w.meanings[0] ?? ''])].map((m) => m.replace(/\([^)]*\)/g, ''))
    const matches = (th) => senses.some((m) => th.words.test(m)) || (th.chars && th.chars.test(w.id)) || (th.pos && th.pos.test(w.pos[0] ?? ''))
    // HSK 4–6: the first matching unit that still has room; HSK 1–3: the first match, or the commonest-first deal
    const t = adv ? themes.findIndex((th, i) => units[i].length < target && matches(th)) : themes.findIndex(matches)
    if (t >= 0 && units[t].length < target) {
      units[t].push(w)
      why.set(w.id, themes[t].key)
    } else rest.push(w)
  }
  // HSK 4–6: a word whose main sense fits no unit may still fit one by a later sense (a weaker match)
  if (adv) {
    const left = rest.splice(0)
    for (const w of left) {
      // single characters have too many senses to trust a later one
      if ([...w.id.replace(/:\d+$/, '')].length < 2) {
        rest.push(w)
        continue
      }
      const all = w.meanings.map((m) => m.replace(/\([^)]*\)/g, ''))
      const t = themes.findIndex((th, i) => units[i].length < target && all.some((m) => th.words.test(m)))
      if (t >= 0) {
        units[t].push(w)
        why.set(w.id, `${themes[t].key}~`)
      } else rest.push(w)
    }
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
    const [title, zh, theme] = titles[i]
    ws.sort((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9))
    const grammar = GRAMMAR[level][num]
    // themed words and core (frequency) words make separate lessons, in order of their commonest word
    const chunks = (list, label) => {
      const count = Math.max(1, Math.round(list.length / lessonSize))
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
// ── HSK 7–9: five domains × three units, the commonest ~300 words of each (idioms: all of them). ──────────────────────
// A word is in at most one lesson; the rest of the band is left to the deck, the reader and the dictionary.
const L7_PER_DOMAIN = 300
const L7_LESSONS_PER_UNIT = 5
const L7_DOMAINS = [
  {
    key: 'news',
    units: [
      ['News: politics and society', '政治和社会', 'Government, policy and public life', re('politic* government* policy policies official* party election* vote* president minister* leader* authority administrat* reform* congress citizen* population society social public state national nation* system law laws lawyer* lawsuit* lawful regime committee organi[sz]ation* organi[sz]e* union council reporter*  comrade parliament* constitution* legislat* member* candidate* nominat* appoint* cabinet federal* empire kingdom republic ruling people populace masses civilian* union socialis* capitalis* ism revolution* domestic affairs welfare charity honou?r medal ministry bureau aristocrat* lord* knight* queen* empress prince* princess* royal noble* mission declaration* constitution* parliament* elect* census class status')],
      ['News: world affairs', '国际新闻', 'Countries, conflict and security', re('international foreign* world global country countries military army war* troops soldier* weapon* security terror* attack* peace treaty alliance border sanction* conflict* invasion nuclear region* diplomat* embassy ambassador navy defen* enemy missile* tank* armed arms spy spies patrol* surrender* invade* invasion* battle* troop* front blockade* hostage* terror* warfare navy bomb* fighter* ceasefire territory territorial boundary coastal harbou?r* intelligence defence defense strategic strategy tactic* deploy* mobili* garrison* drill* exercise* siege')],
      ['News: crime, law and disaster', '事故和灾难', 'Courts, accidents and emergencies', re('crime criminal* police court* judge* lawyer* prison* arrest* accident* disaster* earthquake* flood* fire* rescue* victim* death* dead injur* epidemic* emergency suspect* violat* illegal investigat* rumou?r* scandal* incident* case* trial punish* kill* murder* theft steal* rob* kidnap* bribe* corrupt* fraud* defraud* forge* cheat* deceiv* lie lies witness* verdict judgment* sentence* judicial prosecut* appeal* detain* custody missing disappear* corpse fatal infect* vaccine* virus* cancer* disease* tumou?r* wound* blood bleed* gang* thug* rogue* harass* abus* mistreat* torture* escape* flee* tragedy collapse* hostage* bully* insult* offen* guilt* innocent* victim* hurt* poison* drug* addict* gamble* gambling smuggl* illegal* penalty* punish* fine* ban* prohibit*')],
    ],
  },
  {
    key: 'business',
    units: [
      ['Business: markets and trade', '市场和贸易', 'Selling, buying and brands', re('market* trade* sale* sell* buy* price* goods product* export* import* consum* retail* brand* customer* supply demand shop* commodit* compet* advertis* merchant* vendor* wholesale fashion trend* luxury sedan truck* vehicle* retail* store* shopping apartment* real villa* hotel* diamond ring necklace perfume* jewel* label* barcode taste* flavou?r* delicious candy honey sweet* food* drink* wine* cuisine ingredient* restaurant* menu* cook* snack* trade* sponsor* franchise* chain* outlet* package* packag*')],
      ['Business: money and finance', '金融', 'Banks, investment and the economy', re('financ* bank* invest* stock* fund* capital* profit* loss* debt* loan* tax* income currency economic* economy budget cost* asset* insur* credit* bond* interest deposit* wealth* money cash fee* rent share* shareholder* board pound sterling dollar* euro* auction* reward* salary* pension* pay* wage* bonus* rent* purchase* afford* wealthy rich poor poverty bankrupt* revenue* fiscal audit* quota* price* worth value* valuation fee* levy* subsid* donat* fund-raising mortgage* lease*')],
      ['Business: companies and contracts', '公司和合同', 'Firms, deals and management', re('company companies enterprise* corporat* firms contract* agreement* manage* business* industr* factory factories production manufactur* employ* staff boss* partner* cooperat* negotiat* merge* shareholder* bid* project* office* signature* signing organi[sz]ation* organi[sz]e* chairman director executive board director* chairman* corporate manager* executive* employ* hire* dismiss* expel* appoint* promot* resign* career* job* occupation* mission duty* fulfil* regulat* clause* license* standard* norm* procedure* construction construct* site* engineer* operation* operation*   deploy* implement* schedule* progress* deadline* assign* authori* supervis* oversee* monitor* administrat*')],
    ],
  },
  {
    key: 'academic',
    units: [
      ['Academic: research and method', '研究方法', 'Studies, data and evidence', re('research* study studies method* analy* data experiment* survey* evidence theor* hypothes* measure* statistic* investigat* test tests testing result* conclu* discover* scholar* academic* thesis paper* examine* verif* sample* calculat* recommend* domain computer* semiconductor* data* database* server*  sample* random* scan* identify* recogni* verif* assess* appraise* review* evaluat* excavat* archaeolog* curve* frequency simulat* imitat* index* indicator* record* assume* assumption* suppose* speculat* predict* estimat* forecast* infer* deduce* deduct* judge*  detect* diagnos* examine* inspect* compar* contrast* correlat* statistic*')],
      ['Academic: science and nature', '科学', 'Matter, life and the universe', re('science* scientific physic* chemi* biolog* cell* gene* genetic atom* molecul* energy matter substance* element* species organism* earth planet* space geolog* mathemat* formula nuclear material* mineral* ecolog* particle* evolution ocean atmosphere metal* rock* crystal liquid* gas* fiber fibre* protein* hormone* clone* tissue* organ* artery* physiology* universe* constellation* radiation radiate* laser* engine* machine* electr* magnet* chemical* alcohol* ethanol* fat* anesthesia* immun* geography* satellite* solar* gravity* vacuum* oxygen* carbon*  silicon* semiconductor* digital* software* network* internet* wireless* hard* disk* anatomy* medical* clinical* therapy* surgery* cure* symptom* dna')],
      ['Academic: concepts and thought', '概念', 'Ideas, categories and abstractions', re('concept* principle* philosoph* logic* reason* abstract* essence nature phenomen* category structure function* system* feature* characteristic* factor* aspect* relation* significance definition value* ideal* culture* social psycholog* belief* knowledge doctrine criterion theory idea* notion* mindset* thought* intuition* spirit* soul* consciousness* eternal* destiny* fate*  chaos* freedom* justice* equal* moral* ethic* honou?r* dignity* virtue* sin* cause* effect* tendency* relative* absolute* category* attitude*  perspective* view* viewpoint* mentality* motive* purpose* intent* goal* aim* meaning* implication* essence* mission* reality* truth*   premise* limit* extreme*')],
    ],
  },
  {
    key: 'literature',
    units: [
      ['Literature: feelings and moods', '感情', 'Emotion, longing and sorrow', re('emotion* feeling* sad sadness sorrow* joy* happy lonely sigh* cry crying tears nostalgi* longing sentiment* love* affection* pity grief anxious melanchol* gloom* yearn* passion* romantic  regret* heart worr* sympath* moved miss jealous* envy* embarrass* awkward* amaze* surprise* fear* terrible* horrif* panic* despair* depress* grieve* solitary* alone* touched* grateful* gratitude* comfort* cozy* warm* desire* lust* temptation* entice* torment* struggl* pain painful worry* shy* proud* pride* ashamed* shame* disgust* cheer cheerful excite* delight* bless* pray* prayer* miracle* fate* hope* wish* dream* soul* spirit* memory* memories* recall* remember* forget* mourn* weep* bored* annoy* angry* anger* rage* hatred* hate*')],
      ['Literature: scenery and nature', '景色', 'Sky, water, seasons and landscape', re('scenery landscape* mountain* river* moon sun wind cloud* rain snow flower* tree* grass sky sea wave* star stars shadow* dawn dusk sunset spring autumn field* valley lake bird* fragrant* misty mist light* dark* water stream* forest* sunrise sunlight night* evening* morning* beach* coast* shore* desert* cave* corridor* roof* corner* tunnel* window* garden* village* rose* honey* wing* phoenix* lion* tiger* dragon* animal* cotton silk* jade* gold* silver* diamond* crystal* rock* stone* sand* mud* soil* earth* ground* wind* breeze* storm* thunder* lightning* ice* flame* fire* blaze* torch* candle* lamp* sunshine* moonlight* starlight* horizon* distance* distant* remote* vast* boundless*')],
      ['Literature: people and description', '描写', 'Looks, manner, stories and style', re('appearance face eyes smile* figure voice gaze glance look* expression* walk* stride* gentle elegant* graceful ugly beautiful* noble vulgar character* story novel* poem* poetry verse writer* author* narrat* tale* legend* plot hero* portray* describe* depict* literary poetic* literature style rhetoric* posture* gesture* attire* dress* hairstyle* makeup* neck* arm* shoulder* lip* knee* throat* tooth* teeth* body* head* elegan* grace* glamou?r* charm* handsome* cute* tone manner* personality* temper* kind* cruel* evil* sinister* innocent* naive* clever* foolish* idiot* fool* madman* devil* monster* angel* villain* girl* boy* lady* gentleman* old* young* child* baby* infant* ancestor* relative* family* wedding* marriage* single* unmarried* lover* sweetheart* couple* nanny* soul* ghost* spirit*')],
    ],
  },
]
const L7_IDIOMS = [
  ['Idioms: the commonest', '常用成语', 'Four-character idioms you will meet most often'],
  ['Idioms: widening the range', '成语', 'More idioms, from thought to behaviour'],
  ['Idioms: the rarer ones', '成语故事', 'Less frequent idioms for confident readers'],
]
{
  const strip = (m) => m.replace(/\([^)]*\)/g, '')
  const all = readJson('src/data/lexicon/L7.json').words.toSorted((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9))
  const isIdiom = (w) => w.meanings.some((m) => /\(idiom\)/.test(m))
  const idioms = all.filter(isIdiom).slice(0, L7_PER_DOMAIN)
  const picked = new Set(idioms.map((w) => w.id))
  const pools = L7_DOMAINS.map((d) => ({ ...d, words: [], re: new RegExp(d.units.map((u) => u[3].source).join('|'), 'i') }))
  // commonest first: a word goes to the first domain (in order) whose regexes match its main sense and that still has room
  for (const w of all) {
    if (picked.has(w.id) || isIdiom(w)) continue
    const senses = [...new Set([w.gloss, w.meanings[0] ?? ''])].map(strip)
    const d = pools.find((p) => p.words.length < L7_PER_DOMAIN && senses.some((m) => p.re.test(m)))
    if (d) {
      d.words.push(w)
      picked.add(w.id)
    }
  }
  // a domain that is still short takes words whose later senses fit (weaker; multi-character words only)
  for (const p of pools) {
    for (const w of all) {
      if (p.words.length >= L7_PER_DOMAIN) break
      if (picked.has(w.id) || isIdiom(w) || [...w.id.replace(/:\d+$/, '')].length < 2) continue
      if (w.meanings.some((m) => p.re.test(strip(m)))) {
        p.words.push(w)
        picked.add(w.id)
      }
    }
  }
  report.push('## L7 (HSK 7–9)', '')
  const writeUnit = (num, [title, zh, theme], ws, label) => {
    const id = `l7-${String(num).padStart(2, '0')}`
    const per = Math.ceil(ws.length / L7_LESSONS_PER_UNIT)
    const lessons = Array.from({ length: L7_LESSONS_PER_UNIT }, (_, k) => ws.slice(k * per, (k + 1) * per)).filter((c) => c.length).map((c, k) => ({
      id: `${id}-${k + 1}`,
      title: `${label}: ${c.slice(0, 3).map((w) => w.id).join('、')}…`,
      words: c.map((w) => w.id),
      drills: [{ generator: 'meaning', count: 6 }, { generator: 'en-zh', count: 4 }, { generator: 'listen', count: 2 }, { generator: 'match' }],
    }))
    const checkpoint = [{ generator: 'meaning', count: 6 }, { generator: 'en-zh', count: 5 }, { generator: 'listen', count: 3 }]
    const file = `src/data/content/units/${id}.json`
    let old
    try {
      old = readJson(file)
    } catch {
      old = null
    }
    const py = old?.py && old.zh === zh ? old.py : undefined
    const ordered = { $schema: '../../../../schemas/unit.schema.json', id, level: 'L7', number: num, title, zh, ...(py ? { py } : {}), theme, ...(old?.summary ? { summary: old.summary } : {}), lessons, checkpoint }
    writeFileSync(file, JSON.stringify(ordered, null, 2) + '\n')
    report.push(`### ${id} ${title} (${ws.length} words, ${lessons.length} lessons)`, '', ws.map((w) => `${w.id} ${w.gloss}`).join(' · '), '')
  }
  let num = 0
  for (const d of pools) {
    // sub-themes first (commonest first, up to a third each), the rest of the domain fills what is left in frequency order
    const target = Math.ceil(d.words.length / d.units.length)
    const units = d.units.map(() => [])
    const rest = []
    for (const w of d.words) {
      const senses = [...new Set([w.gloss, w.meanings[0] ?? ''])].map(strip)
      const t = d.units.findIndex((u, i) => units[i].length < target && senses.some((m) => u[3].test(m)))
      if (t >= 0) units[t].push(w)
      else rest.push(w)
    }
    for (const w of rest) units[units.findIndex((u) => u.length < target)].push(w)
    units.forEach((ws, i) => writeUnit(++num, d.units[i], ws.toSorted((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9)), d.units[i][0].split(': ')[0]))
  }
  const per = Math.ceil(idioms.length / 3)
  L7_IDIOMS.forEach((t, i) => writeUnit(++num, t, idioms.slice(i * per, (i + 1) * per), 'Idioms'))
  const total = all.length
  report.push('', `L7: ${picked.size} of ${total} words are in a lesson (${[...pools.map((p) => `${p.key} ${p.words.length}`), `idioms ${idioms.length}`].join(', ')}); ${total - picked.size} are left for the deck, the reader and the dictionary.`, '')
  console.log(`L7: ${picked.size} of ${total} words in lessons; ${total - picked.size} left out`)
}

writeFileSync('tools/reports/units.md', report.join('\n'))
console.log('units: written; report in tools/reports/units.md')

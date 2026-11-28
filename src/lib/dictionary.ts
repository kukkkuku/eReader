// 무료 · 키 없는 공개 API만 쓴다.
//  - 뜻 · 발음기호 · 예문: Free Dictionary API (api.dictionaryapi.dev)
//  - 어원: Wiktionary (en.wiktionary.org, 읽기 전용 공개 API)

export interface Definition {
  def: string
  example?: string
}
export interface Meaning {
  pos: string
  defs: Definition[]
}
export interface DictEntry {
  /** 실제로 찾은 단어(누른 단어의 원형일 수 있음) */
  word: string
  phonetic?: string
  audio?: string
  meanings: Meaning[]
}

const MAX_POS = 4
const MAX_DEFS = 3

const DOUBLE = /([bcdfghjklmnpqrstvwxz])\1$/

/** 누른 단어 → 사전에서 찾아볼 후보(먼저 그대로, 안 나오면 원형 추정) */
export function candidates(raw: string): string[] {
  const w = raw.toLowerCase().replace(/’/g, "'")
  const out: string[] = [w]
  const push = (s: string) => {
    if (s.length >= 2 && !out.includes(s)) out.push(s)
  }
  let b = w.replace(/'s$/, '').replace(/s'$/, 's')
  b = b.replace(/n't$/, '').replace(/'(ll|re|ve|d|m)$/, '')
  if (b !== w) push(b)
  if (b.includes('-')) for (const part of b.split('-')) push(part)
  if (b.endsWith('ies')) push(b.slice(0, -3) + 'y')
  if (b.endsWith('ied')) push(b.slice(0, -3) + 'y')
  if (b.endsWith('es')) push(b.slice(0, -2))
  if (b.endsWith('s')) push(b.slice(0, -1))
  if (b.endsWith('ed')) {
    const s = b.slice(0, -2)
    push(s)
    push(s + 'e')
    if (DOUBLE.test(s)) push(s.slice(0, -1))
  }
  if (b.endsWith('ing')) {
    const s = b.slice(0, -3)
    push(s)
    push(s + 'e')
    if (DOUBLE.test(s)) push(s.slice(0, -1))
  }
  if (b.endsWith('ily')) push(b.slice(0, -3) + 'y')
  if (b.endsWith('ly')) push(b.slice(0, -2))
  if (b.endsWith('er')) push(b.slice(0, -2))
  if (b.endsWith('est')) push(b.slice(0, -3))
  return out
}

class NotFound extends Error {}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal })
  if (res.status === 404) throw new NotFound()
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

interface ApiPhonetic {
  text?: string
  audio?: string
}
interface ApiEntry {
  word?: string
  phonetic?: string
  phonetics?: ApiPhonetic[]
  meanings?: { partOfSpeech?: string; definitions?: { definition?: string; example?: string }[] }[]
}

function normAudio(u: string): string {
  return u.startsWith('//') ? `https:${u}` : u
}

function toEntry(word: string, data: ApiEntry[]): DictEntry | null {
  const phon = data.flatMap((e) => e.phonetics ?? [])
  const phonetic = data.map((e) => e.phonetic).find(Boolean) ?? phon.map((p) => p.text).find(Boolean)
  const audios = phon.map((p) => p.audio).filter((a): a is string => !!a)
  const audio = audios.find((a) => /-us\./i.test(a)) ?? audios[0]
  const byPos = new Map<string, Definition[]>()
  for (const e of data) {
    for (const m of e.meanings ?? []) {
      const pos = m.partOfSpeech || 'etc'
      const list = byPos.get(pos) ?? []
      for (const d of m.definitions ?? []) {
        if (d.definition && list.length < MAX_DEFS) list.push({ def: d.definition, example: d.example || undefined })
      }
      byPos.set(pos, list)
    }
  }
  const meanings = [...byPos]
    .filter(([, defs]) => defs.length)
    .slice(0, MAX_POS)
    .map(([pos, defs]) => ({ pos, defs }))
  if (!meanings.length) return null
  return { word: data[0]?.word ?? word, phonetic, audio: audio ? normAudio(audio) : undefined, meanings }
}

const dictCache = new Map<string, DictEntry | null>()

/** 못 찾으면 null, 인터넷 문제 등이면 예외 */
export async function lookupDictionary(raw: string, signal?: AbortSignal): Promise<DictEntry | null> {
  for (const c of candidates(raw)) {
    if (dictCache.has(c)) {
      const hit = dictCache.get(c)!
      if (hit) return hit
      continue
    }
    try {
      const data = (await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(c)}`, signal)) as ApiEntry[]
      const entry = Array.isArray(data) ? toEntry(c, data) : null
      dictCache.set(c, entry)
      if (entry) return entry
    } catch (e) {
      if (e instanceof NotFound) {
        dictCache.set(c, null)
        continue
      }
      throw e
    }
  }
  return null
}

interface WiktSection {
  toclevel: number
  line: string
  index: string
}

const WIKT = 'https://en.wiktionary.org/w/api.php'
const wiktBase = (word: string) =>
  `${WIKT}?action=parse&page=${encodeURIComponent(word)}&format=json&formatversion=2&origin=*`

// 한 단어의 구역 목록은 어원 · 번역표가 함께 쓴다(요청 수를 줄이려고 한 번만 받는다)
const sectionCache = new Map<string, Promise<WiktSection[]>>()
function wiktSections(word: string): Promise<WiktSection[]> {
  let p = sectionCache.get(word)
  if (!p) {
    p = getJson(`${wiktBase(word)}&prop=sections`)
      .then((s) => (s as { parse?: { sections?: WiktSection[] } }).parse?.sections ?? [])
      .catch((e) => {
        sectionCache.delete(word) // 인터넷 문제로 실패한 것은 기억하지 않는다
        if (e instanceof NotFound) return []
        throw e
      })
    sectionCache.set(word, p)
  }
  return p
}

/** 영어(English) 구역 안의 하위 구역만 */
function englishSections(all: WiktSection[]): WiktSection[] {
  const en = all.findIndex((x) => x.toclevel === 1 && x.line === 'English')
  if (en < 0) return []
  let end = all.findIndex((x, i) => i > en && x.toclevel === 1)
  if (end < 0) end = all.length
  return all.slice(en + 1, end)
}

async function sectionHtml(word: string, index: string): Promise<string> {
  const t = (await getJson(`${wiktBase(word)}&prop=text&section=${index}`)) as { parse?: { text?: string } }
  return t.parse?.text ?? ''
}

const etyCache = new Map<string, string | null>()

/** 어원(영어 원문). 없으면 null. */
export async function lookupEtymology(word: string): Promise<string | null> {
  if (etyCache.has(word)) return etyCache.get(word)!
  let result: string | null = null
  const eti = englishSections(await wiktSections(word)).find((x) => /^Etymology/.test(x.line) && /^\d+$/.test(x.index))
  if (eti) {
    const html = await sectionHtml(word, eti.index)
    if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      doc.querySelectorAll('sup, style, script, .mw-editsection').forEach((n) => n.remove())
      const text = Array.from(doc.querySelectorAll('p'))
        .map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' ')
      if (text) result = text.length > 700 ? text.slice(0, 700).replace(/\s+\S*$/, '') + '…' : text
    }
  }
  etyCache.set(word, result)
  return result
}

export interface KoSense {
  gloss: string
  ko: string[]
  /** 번역표가 속한 품사(noun · verb · adjective …). 알 수 없으면 없음 */
  pos?: string
  /** 영어 풀이를 자동번역한 것(번역표에 없는 품사를 채움) */
  machine?: boolean
}

/** 번역표 HTML에서 한국어(Korean) 줄만 뽑는다. 뜻(gloss)별로 묶는다. */
export function parseKoTranslations(html: string): KoSense[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: KoSense[] = []
  doc.querySelectorAll('li').forEach((li) => {
    if (!/^\s*Korean\b/.test(li.textContent ?? '')) return
    const ko = Array.from(li.querySelectorAll('[lang="ko"]'))
      .map((n) => (n.textContent ?? '').trim())
      .filter(Boolean)
    if (!ko.length) return
    const box = li.closest('[data-gloss]')
    const gloss = (box?.getAttribute('data-gloss') ?? li.closest('.NavFrame')?.querySelector('.NavHead')?.textContent ?? '').replace(/\s+/g, ' ').trim()
    out.push({ gloss, ko: [...new Set(ko)] })
  })
  return out
}

const trCache = new Map<string, KoSense[]>()

/** Wiktionary 번역표의 한국어 번역(뜻별). 없으면 빈 배열. */
export async function lookupKoTranslations(word: string): Promise<KoSense[]> {
  const hit = trCache.get(word)
  if (hit) return hit
  const all = englishSections(await wiktSections(word))
  const secs = all.filter((x) => /^Translations/.test(x.line) && /^\d+$/.test(x.index)).slice(0, 4)
  const POS_LINE = /^(Noun|Verb|Adjective|Adverb|Preposition|Conjunction|Pronoun|Interjection|Determiner|Numeral|Article|Particle)\b/
  const out: KoSense[] = []
  for (const sec of secs) {
    // 이 번역표 바로 앞에 나온 품사 구역이 이 번역표의 품사
    const at = all.indexOf(sec)
    const posSec = [...all.slice(0, at)].reverse().find((x) => POS_LINE.test(x.line))
    const pos = posSec ? posSec.line.match(POS_LINE)![1].toLowerCase() : undefined
    for (const k of parseKoTranslations(await sectionHtml(word, sec.index))) {
      if (!out.some((o) => o.gloss === k.gloss && o.ko.join() === k.ko.join())) out.push({ ...k, pos })
    }
  }
  trCache.set(word, out)
  return out
}

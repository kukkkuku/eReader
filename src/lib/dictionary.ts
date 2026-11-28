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

const etyCache = new Map<string, string | null>()

/** 어원(영어 원문). 없으면 null. */
export async function lookupEtymology(word: string, signal?: AbortSignal): Promise<string | null> {
  if (etyCache.has(word)) return etyCache.get(word)!
  const base = `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(word)}&format=json&formatversion=2&origin=*`
  let result: string | null = null
  try {
    const s = (await getJson(`${base}&prop=sections`, signal)) as { parse?: { sections?: WiktSection[] } }
    const sections = s.parse?.sections ?? []
    const en = sections.findIndex((x) => x.toclevel === 1 && x.line === 'English')
    if (en >= 0) {
      let end = sections.findIndex((x, i) => i > en && x.toclevel === 1)
      if (end < 0) end = sections.length
      const eti = sections.slice(en + 1, end).find((x) => /^Etymology/.test(x.line) && /^\d+$/.test(x.index))
      if (eti) {
        const t = (await getJson(`${base}&prop=text&section=${eti.index}`, signal)) as { parse?: { text?: string } }
        const html = t.parse?.text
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
    }
  } catch (e) {
    if (!(e instanceof NotFound)) throw e
  }
  etyCache.set(word, result)
  return result
}

// 한국어 뜻 · 문장 해석.
//  - Gemini 키가 있으면: 문장 속 문맥에 맞는 뜻 · 자연스러운 해석(Google AI Studio 무료 한도 안에서)
//  - 키가 없거나 실패하면: Wiktionary 번역표(뜻별 한국어 번역, 무료 · 키 없음), 그것도 없으면 MyMemory 무료 자동번역
//    (MyMemory는 단어 하나를 번역하면 사람 이름 같은 엉뚱한 결과가 섞여 마지막 수단으로만 씀)
import { candidates, lookupKoTranslations, type KoSense } from './dictionary'
import { getSettings } from './settings'

export type Source = 'gemini' | 'wiktionary' | 'mymemory'

export interface KoWord {
  meaning: string
  other: string[]
  pos?: string
  source: Source
  /** Wiktionary 번역표: 영어 뜻 한 줄 → 한국어 번역들 */
  senses?: KoSense[]
  /** 사용자에게 알릴 말(예: AI 대신 자동번역을 쓴 이유) */
  note?: string
}
export interface KoSentence {
  ko: string
  source: Source
  note?: string
}

type Kind = 'quota' | 'key' | 'model' | 'network' | 'other'
export class AiError extends Error {
  kind: Kind
  constructor(kind: Kind, message: string) {
    super(message)
    this.kind = kind
  }
}

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  return JSON.parse(t)
}

async function gemini(prompt: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const { geminiKey, geminiModel } = getSettings()
  let res: Response
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new AiError('network', '인터넷에 연결하지 못했어요.')
  }
  if (!res.ok) {
    let msg = ''
    try {
      msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''
    } catch {
      /* 무시 */
    }
    if (res.status === 429) throw new AiError('quota', '무료 한도를 넘었어요. 잠시 뒤에 다시 해 보세요.')
    if (res.status === 404) throw new AiError('model', '모델 이름을 찾을 수 없어요. 설정에서 모델 이름을 확인하세요.')
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      if (/api key|API_KEY|permission|credential/i.test(msg)) throw new AiError('key', 'AI 키가 올바르지 않아요.')
      throw new AiError('other', `AI 요청이 거절됐어요(${res.status}). ${msg}`.trim())
    }
    throw new AiError('other', `AI 서버 오류(${res.status})`)
  }
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  try {
    const out = parseJson(text)
    if (out && typeof out === 'object') return out as Record<string, unknown>
  } catch {
    /* 아래에서 오류 */
  }
  throw new AiError('other', 'AI 응답을 읽지 못했어요.')
}

function decodeEntities(s: string): string {
  const t = document.createElement('textarea')
  t.innerHTML = s
  return t.value
}

interface MyMemoryResp {
  responseStatus?: number | string
  responseData?: { translatedText?: string }
  matches?: { translation?: string }[]
}

async function myMemory(text: string, signal?: AbortSignal): Promise<{ text: string; alts: string[] }> {
  const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|ko`, { signal })
  if (!res.ok) throw new AiError('other', '자동번역 서버 오류')
  const j = (await res.json()) as MyMemoryResp
  const out = decodeEntities(j.responseData?.translatedText ?? '').trim()
  if (/MYMEMORY WARNING/i.test(out)) throw new AiError('quota', '무료 자동번역의 오늘 한도를 모두 썼어요.')
  if (Number(j.responseStatus) !== 200 || !out) throw new AiError('other', '번역 결과를 받지 못했어요.')
  const alts = [...new Set((j.matches ?? []).map((m) => decodeEntities(m.translation ?? '').trim()))].filter((x) => x && x !== out && !/^[\x00-\x7F]*$/.test(x))
  return { text: out, alts: alts.slice(0, 2) }
}

/** 긴 문장은 문장부호 기준으로 450자 이하로 나눠 번역(MyMemory는 요청당 500자 제한) */
async function myMemoryLong(text: string, signal?: AbortSignal): Promise<string> {
  if (text.length <= 450) return (await myMemory(text, signal)).text
  const parts: string[] = []
  let cur = ''
  for (const piece of text.split(/(?<=[,;:.!?])\s+/)) {
    if ((cur + ' ' + piece).length > 450 && cur) {
      parts.push(cur)
      cur = piece
    } else cur = cur ? `${cur} ${piece}` : piece
  }
  if (cur) parts.push(cur)
  const out: string[] = []
  for (const p of parts) out.push((await myMemory(p.slice(0, 480), signal)).text)
  return out.join(' ')
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

const wordCache = new Map<string, KoWord>()
const sentCache = new Map<string, KoSentence>()

function noteFor(e: unknown): string | undefined {
  if (e instanceof AiError) return `${e.message} 대신 무료 자동번역을 썼어요.`
  return undefined
}

export async function translateWordKo(word: string, sentence: string, signal?: AbortSignal): Promise<KoWord> {
  const { geminiKey, geminiModel } = getSettings()
  const ck = `${geminiKey ? geminiModel : 'mm'}|${word.toLowerCase()}|${sentence}`
  const hit = wordCache.get(ck)
  if (hit) return hit
  let note: string | undefined
  if (geminiKey) {
    try {
      const prompt =
        `You are an English-Korean learner's dictionary. In the sentence below, explain the word "${word}".\n` +
        `Sentence: "${sentence || word}"\n` +
        `Return JSON only: {"base":"dictionary form of the word","pos":"품사 in Korean (e.g. 명사, 동사)",` +
        `"meaning":"뜻 in Korean as used in THIS sentence, short (2-8 words)","other":["up to 2 other common Korean meanings, each short"]}`
      const j = await gemini(prompt, signal)
      const meaning = str(j.meaning)
      if (!meaning) throw new AiError('other', 'AI가 뜻을 돌려주지 않았어요.')
      const other = Array.isArray(j.other) ? j.other.map(str).filter(Boolean).slice(0, 2) : []
      const out: KoWord = { meaning, other, pos: str(j.pos) || undefined, source: 'gemini' }
      wordCache.set(ck, out)
      return out
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      note = noteFor(e)
    }
  }
  const wk = await wiktionaryKo(word)
  if (wk) {
    const out: KoWord = { ...wk, note }
    wordCache.set(ck, out)
    return out
  }
  const mm = await myMemory(word.toLowerCase(), signal)
  const out: KoWord = { meaning: mm.text, other: mm.alts, source: 'mymemory', note }
  wordCache.set(ck, out)
  return out
}

/** Wiktionary 번역표에서 한국어 뜻을 찾는다(원형 후보를 차례로). 못 찾거나 접속이 안 되면 null. */
async function wiktionaryKo(word: string): Promise<KoWord | null> {
  try {
    for (const c of candidates(word).slice(0, 4)) {
      const senses = await lookupKoTranslations(c)
      if (!senses.length) continue
      const first = senses[0].ko.slice(0, 2).join(', ')
      const rest = [...new Set(senses.flatMap((s) => s.ko))].filter((k) => !first.includes(k)).slice(0, 4)
      return { meaning: first, other: rest, source: 'wiktionary', senses: senses.slice(0, 6) }
    }
  } catch {
    /* 접속 문제 등 → 다음 방법 */
  }
  return null
}

export async function translateSentenceKo(text: string, signal?: AbortSignal): Promise<KoSentence> {
  const { geminiKey, geminiModel } = getSettings()
  const ck = `${geminiKey ? geminiModel : 'mm'}|${text}`
  const hit = sentCache.get(ck)
  if (hit) return hit
  let note: string | undefined
  if (geminiKey) {
    try {
      const prompt =
        `Translate the English text into natural, fluent Korean the way a skilled human translator would, ` +
        `faithful to the meaning and tone, without translationese.\nText: "${text}"\nReturn JSON only: {"ko":"..."}`
      const j = await gemini(prompt, signal)
      const ko = str(j.ko)
      if (!ko) throw new AiError('other', 'AI가 해석을 돌려주지 않았어요.')
      const out: KoSentence = { ko, source: 'gemini' }
      sentCache.set(ck, out)
      return out
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      note = noteFor(e)
    }
  }
  const out: KoSentence = { ko: await myMemoryLong(text, signal), source: 'mymemory', note }
  sentCache.set(ck, out)
  return out
}

/** 설정 화면의 「키 확인」 */
export async function testGemini(): Promise<void> {
  const j = await gemini('Return JSON only: {"ko":"안녕"} (translate "hello" to Korean).')
  if (!str(j.ko)) throw new AiError('other', 'AI 응답이 비어 있어요.')
}

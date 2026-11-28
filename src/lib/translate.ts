// 한국어 뜻 · 문장 해석.
//  - Gemini 키가 있으면: 문장 속 문맥에 맞는 뜻 · 자연스러운 해석(Google AI Studio 무료 한도 안에서)
//  - 키가 없거나 실패하면: Wiktionary 번역표(뜻별 한국어 번역, 무료 · 키 없음), 그것도 없으면 MyMemory 무료 자동번역
//    (MyMemory는 단어 하나를 번역하면 사람 이름 같은 엉뚱한 결과가 섞여 마지막 수단으로만 씀)
import { candidates, lookupKoTranslations, type KoSense } from './dictionary'
import { getSettings } from './settings'

export type Source = 'gemini' | 'wiktionary' | 'mymemory' | 'builtin'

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

type Kind = 'quota' | 'key' | 'model' | 'network' | 'server' | 'other'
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

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const TIMEOUT_MS = 25_000

/** 외부에서 받은 중단 신호와 시간 제한을 함께 쓰는 fetch */
async function fetchWithTimeout(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  const ac = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    ac.abort()
  }, TIMEOUT_MS)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    return await fetch(url, { ...init, signal: ac.signal })
  } catch (e) {
    if (timedOut) throw new AiError('network', `${TIMEOUT_MS / 1000}초 안에 응답이 없었어요. 인터넷 연결을 확인하거나 잠시 뒤에 다시 해 보세요.`)
    if ((e as Error).name === 'AbortError') throw e
    throw new AiError('network', '구글 서버에 연결하지 못했어요(인터넷 · 콘텐츠 차단기 · 인앱 브라우저 제한일 수 있어요).')
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function errorOf(res: Response): Promise<AiError> {
  let msg = ''
  try {
    msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''
  } catch {
    /* 무시 */
  }
  const detail = msg ? ` (구글 안내: ${msg.replace(/\s+/g, ' ').slice(0, 160)})` : ''
  if (res.status === 429) {
    const zero = /limit:\s*0/i.test(msg)
    return new AiError(
      'quota',
      zero ? `이 모델은 무료 등급에서 쓸 수 없어요.${detail}` : `무료 한도를 넘었어요. 잠시 뒤에 다시 해 보세요.${detail}`,
    )
  }
  if (res.status === 404) return new AiError('model', `모델 이름을 찾을 수 없어요.${detail}`)
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    if (/api key|API_KEY|credential/i.test(msg)) return new AiError('key', `AI 키가 올바르지 않아요.${detail}`)
    return new AiError('other', `AI 요청이 거절됐어요(${res.status}).${detail}`)
  }
  if (res.status === 503 || res.status === 500 || res.status === 504) {
    return new AiError('server', `구글 AI 서버가 지금 혼잡하거나 점검 중이에요(${res.status}). 잠시 뒤에 다시 해 보세요.${detail}`)
  }
  return new AiError('other', `AI 서버 오류(${res.status}).${detail}`)
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

/** 구글 서버가 일시적으로 혼잡하면(500 · 503 · 504) 잠깐 쉬었다가 두 번까지 다시 시도한다 */
async function gemini(prompt: string, signal?: AbortSignal, modelOverride?: string, retries = 2): Promise<Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await geminiOnce(prompt, signal, modelOverride)
    } catch (e) {
      if (e instanceof AiError && e.kind === 'server' && attempt < retries) {
        await sleep(1200 * (attempt + 1))
        continue
      }
      throw e
    }
  }
}

async function geminiOnce(prompt: string, signal?: AbortSignal, modelOverride?: string): Promise<Record<string, unknown>> {
  const { geminiKey, geminiModel } = getSettings()
  const model = modelOverride ?? geminiModel
  const res = await fetchWithTimeout(
    `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    },
    signal,
  )
  if (!res.ok) throw await errorOf(res)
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

/** 이 키로 쓸 수 있는 텍스트 모델(flash 계열) 이름들. 정식 버전을 앞에, 미리보기 · 특수 모델은 뒤에. */
async function listFlashModels(): Promise<string[]> {
  const { geminiKey } = getSettings()
  const res = await fetchWithTimeout(`${GEMINI_BASE}/models?pageSize=100`, { headers: { 'x-goog-api-key': geminiKey } })
  if (!res.ok) throw await errorOf(res)
  const data = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] }
  const names = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => (m.name ?? '').replace(/^models\//, ''))
    .filter((n) => /^gemini-.*flash/.test(n) && !/(image|tts|live|embedding|audio|robotics|computer|thinking|exp)/.test(n))
  const score = (n: string) => (/preview|lite/.test(n) ? 1 : 0)
  const ver = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0)
  return [...new Set(names)].sort((a, b) => score(a) - score(b) || ver(b) - ver(a))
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

/** 설정 화면의 「키 확인」. 지금 모델이 안 되면 이 키로 쓸 수 있는 모델을 찾아 바꿔 본다. 쓴 모델 이름을 돌려준다. */
export async function testGemini(): Promise<{ model: string; switched: boolean }> {
  const ask = async (model?: string, retries = 2) => {
    const j = await gemini('Return JSON only: {"ko":"안녕"} (translate "hello" to Korean).', undefined, model, retries)
    if (!str(j.ko)) throw new AiError('other', 'AI 응답이 비어 있어요.')
  }
  const cur = getSettings().geminiModel
  try {
    await ask()
    return { model: cur, switched: false }
  } catch (first) {
    if (!(first instanceof AiError) || first.kind === 'key' || first.kind === 'network') throw first
    let names: string[] = []
    try {
      names = (await listFlashModels()).filter((n) => n !== cur).slice(0, 4)
    } catch {
      throw first
    }
    for (const n of names) {
      try {
        await ask(n, 0)
        return { model: n, switched: true }
      } catch (e) {
        if (e instanceof AiError && e.kind === 'network') throw e
      }
    }
    throw new AiError(first.kind, `${first.message}${names.length ? ` 다른 모델(${names.join(', ')})도 시험했지만 안 됐어요.` : ''}`)
  }
}

// 한국어 뜻 · 문장 해석.
//  - Gemini 키가 있으면: 문장 속 문맥에 맞는 뜻 · 자연스러운 해석(Google AI Studio 무료 한도 안에서)
//  - 키가 없거나 실패하면: Wiktionary 번역표(뜻별 한국어 번역, 무료 · 키 없음), 그것도 없으면 MyMemory 무료 자동번역
//    (MyMemory는 단어 하나를 번역하면 사람 이름 같은 엉뚱한 결과가 섞여 마지막 수단으로만 씀)
import { candidates, lookupDictionary, lookupKoTranslations, type KoSense } from './dictionary'
import { guessPos, POS_KO } from './posGuess'
import { getSettings } from './settings'
import { cleanKo } from './util'
import { mapPrompt, normalizeMap, type SentenceMap } from './sentenceMap'

export type Source = 'gemini' | 'wiktionary' | 'mymemory' | 'builtin'

export interface KoWord {
  /** 구절 풀이일 때: 쉬운 영어 뜻 한 줄 */
  en?: string
  meaning: string
  other: string[]
  pos?: string
  source: Source
  /** Wiktionary 번역표: 영어 뜻 한 줄 → 한국어 번역들 */
  senses?: KoSense[]
  /** 사용자에게 알릴 말(예: AI 대신 자동번역을 쓴 이유) */
  note?: string
  /** 무료 뜻을 먼저 보여 주는 중이고 AI 뜻은 아직 오는 중 */
  aiPending?: boolean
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
const TIMEOUT_MS = 15_000 // 구글 AI 한 번의 응답을 기다리는 시간(보통 1~5초). 길게 기다리면 화면이 「해석 중…」에서 멈춰 보인다
// 단어 뜻 · 문장 해석: 요즘 모델은 휴대폰에서 5초를 넘기기도 해서 20초까지 기다린다(그동안 단어 카드는 무료 뜻을 먼저 보여 준다)
const LOOKUP_TIMEOUT_MS = 20_000
const MM_TIMEOUT_MS = 8_000 // 무료 자동번역(MyMemory)

// ---- AI 사용량 · 한도 보호 ------------------------------------------------------------------
// 무료 한도는 구글 프로젝트(키가 아니라) 단위로 하루(미국 태평양 시간 자정 기준)마다 세고, 모델에 따라 하루 20번 안팎으로 작은 경우도 있다.
// 그래서 (1) 이 앱이 오늘 보낸 AI 요청 수를 세어 설정에서 보여 주고, (2) 한도 오류가 나면 한동안 AI를 건너뛰어 헛요청을 막고,
// (3) 같은 단어 · 문장은 다시 묻지 않도록 결과를 기기에 저장해 둔다.
const USAGE_KEY = 'er-ai-usage'
const BLOCK_KEY = 'er-ai-blocked-until'
const BLOCK_MS = 30 * 60 * 1000 // 한도 오류
const BLOCK_WHY_KEY = 'er-ai-blocked-why'
const THINK_OFF_KEY = 'er-ai-no-thinking-config:' // 값 1 = 이 모델은 thinkingConfig를 지원하지 않음
const AI_CACHE_KEY = 'er-ai-cache-v1'
const AI_CACHE_MAX = 400

function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function lsSet(k: string, v: string): void {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* 저장소를 못 쓰면 이번 한 번만 */
  }
}
const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date())

/** 최근 AI 요청 기록(키는 남기지 않는다): 언제 · 모델 · 걸린 시간 · 됐는지 · 안 된 이유. 안 될 때 원인을 찾으려고 30개까지 둔다 */
const LOG_KEY = 'er-ai-log'
export type AiLog = { t: number; model: string; ms: number; ok: boolean; kind?: string; msg?: string }
function logAi(e: AiLog): void {
  try {
    const all = JSON.parse(lsGet(LOG_KEY) || '[]') as AiLog[]
    lsSet(LOG_KEY, JSON.stringify([...all, e].slice(-30)))
  } catch {
    lsSet(LOG_KEY, JSON.stringify([e]))
  }
}
export function aiLog(): AiLog[] {
  try {
    return JSON.parse(lsGet(LOG_KEY) || '[]') as AiLog[]
  } catch {
    return []
  }
}

/** 오늘(태평양 시간 기준) 이 앱이 구글 AI에 보낸 요청 수 */
export function aiUsageToday(): number {
  try {
    const u = JSON.parse(lsGet(USAGE_KEY) || '{}') as { day?: string; n?: number }
    return u.day === pacificDay() ? u.n ?? 0 : 0
  } catch {
    return 0
  }
}
function bumpUsage(): void {
  lsSet(USAGE_KEY, JSON.stringify({ day: pacificDay(), n: aiUsageToday() + 1 }))
}
/** 한도 오류가 난 뒤 AI를 쉬는 중이면 남은 분(없으면 0) */
export function aiBlockedMinutes(): number {
  if (lsGet(BLOCK_WHY_KEY) === 'network') return 0 // 예전 버전이 응답 없음으로 걸어 둔 쉬기는 무시
  const until = Number(lsGet(BLOCK_KEY) || 0)
  return until > Date.now() ? Math.ceil((until - Date.now()) / 60000) : 0
}
export function clearAiBlock(): void {
  lsSet(BLOCK_KEY, '0')
}
/** 쉬는 이유: 이제 한도 오류('quota')일 때만 쉰다 */
export function aiBlockedWhy(): 'quota' | 'network' {
  return 'quota'
}
function blockAi(ms: number, why: 'quota' | 'network'): void {
  lsSet(BLOCK_KEY, String(Date.now() + ms))
  lsSet(BLOCK_WHY_KEY, why)
}

function cacheGet<T>(k: string): T | undefined {
  try {
    return (JSON.parse(lsGet(AI_CACHE_KEY) || '{}') as Record<string, T>)[k]
  } catch {
    return undefined
  }
}
function cachePut(k: string, v: unknown): void {
  try {
    const all = JSON.parse(lsGet(AI_CACHE_KEY) || '{}') as Record<string, unknown>
    delete all[k]
    all[k] = v // 새로 쓴 것이 맨 뒤
    const keys = Object.keys(all)
    for (const old of keys.slice(0, Math.max(0, keys.length - AI_CACHE_MAX))) delete all[old]
    lsSet(AI_CACHE_KEY, JSON.stringify(all))
  } catch {
    /* 무시 */
  }
}

/** 외부에서 받은 중단 신호와 시간 제한을 함께 쓰는 fetch */
async function fetchWithTimeout(url: string, init: RequestInit, signal?: AbortSignal, ms = TIMEOUT_MS, who = '구글'): Promise<Response> {
  const ac = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    ac.abort()
  }, ms)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    return await fetch(url, { ...init, signal: ac.signal })
  } catch (e) {
    if (timedOut) throw new AiError('network', `${ms / 1000}초 안에 ${who} 서버의 응답이 없었어요. 인터넷 연결을 확인하거나 잠시 뒤에 다시 해 보세요.`)
    if ((e as Error).name === 'AbortError') throw e
    throw new AiError('network', `${who} 서버에 연결하지 못했어요(인터넷 · 콘텐츠 차단기 · 인앱 브라우저 제한일 수 있어요).`)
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
async function gemini(prompt: string, signal?: AbortSignal, modelOverride?: string, retries = 2, ms = LOOKUP_TIMEOUT_MS, think = 0): Promise<Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await geminiOnce(prompt, signal, modelOverride, ms, think)
    } catch (e) {
      if (e instanceof AiError && e.kind === 'server' && attempt < retries) {
        await sleep(1200 * (attempt + 1))
        continue
      }
      throw e
    }
  }
}

/** think = 모델이 속으로 생각해도 되는 토큰 수(0 = 생각 안 함). 문장 구조 분석처럼 따져 봐야 하는 요청만 조금 준다 */
async function geminiOnce(prompt: string, signal?: AbortSignal, modelOverride?: string, ms = LOOKUP_TIMEOUT_MS, think = 0): Promise<Record<string, unknown>> {
  const { geminiKey, geminiModel } = getSettings()
  const model = modelOverride ?? geminiModel
  const wait = aiBlockedMinutes()
  if (wait > 0) throw new AiError(aiBlockedWhy() === 'network' ? 'network' : 'quota', aiBlockedWhy() === 'network' ? `구글 AI의 응답이 없어서 약 ${wait}분 동안 AI를 쉬어요.` : `AI 무료 한도를 다 쓴 것 같아서 약 ${wait}분 동안 AI를 쉬어요.`)
  bumpUsage()
  const t0 = performance.now()
  const log = (ok: boolean, e?: unknown) =>
    logAi({ t: Date.now(), model, ms: Math.round(performance.now() - t0), ok, ...(e instanceof AiError ? { kind: e.kind, msg: e.message.slice(0, 240) } : e ? { kind: 'abort' } : {}) })
  let res: Response
  try {
    res = await fetchWithTimeout(
      `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          // 짧은 뜻 하나를 물을 뿐이라 모델이 속으로 길게 생각(thinking)하지 않게 한다 → 빠르고 토큰도 적게 쓴다. 이 모델이 이 설정을 모르면(400) 한 번 알아 두고 그다음부터는 빼고 보낸다.
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json', ...(lsGet(THINK_OFF_KEY + model) === '1' ? {} : { thinkingConfig: { thinkingBudget: think } }) },
        }),
      },
      signal,
      ms,
    )
  } catch (e) {
    // 응답이 늦거나 연결이 안 돼도 AI를 쉬지 않는다(예전에는 1분 쉬어서 문장 구조 분석까지 막혔다)
    log(false, e)
    throw e
  }
  if (!res.ok) {
    if (res.status === 400 && lsGet(THINK_OFF_KEY + model) !== '1') {
      const raw = await res.clone().text().catch(() => '')
      if (/thinking/i.test(raw) && think > 0) return geminiOnce(prompt, signal, modelOverride, ms, 0) // 생각 토큰을 못 주는 모델이면 생각 없이 한 번 더(이 경우 모델 설정은 그대로 둔다)
      if (/thinking/i.test(raw)) {
        lsSet(THINK_OFF_KEY + model, '1') // 이 모델은 「생각 끄기」 설정을 못 알아듣는다 → 설정 없이 한 번 더
        return geminiOnce(prompt, signal, modelOverride, ms, think)
      }
    }
    const err = await errorOf(res)
    log(false, err)
    if (err.kind === 'quota') blockAi(BLOCK_MS, 'quota')
    throw err
  }
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  try {
    const out = parseJson(text)
    if (out && typeof out === 'object') {
      log(true)
      return out as Record<string, unknown>
    }
  } catch {
    /* 아래에서 오류 */
  }
  const bad = new AiError('other', 'AI 응답을 읽지 못했어요.')
  log(false, bad)
  throw bad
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
  const res = await fetchWithTimeout(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|ko`, {}, signal, MM_TIMEOUT_MS, '무료 자동번역')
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
  if (e instanceof AiError) return `AI 뜻을 받지 못했어요: ${e.message}`
  return undefined
}

/** 무료 뜻(Wiktionary 번역표 → 없으면 무료 자동번역) */
async function freeWordKo(word: string, sentence: string, at: number | undefined, signal?: AbortSignal): Promise<KoWord> {
  const wk = await koSenses(word, sentence, at, signal)
  if (wk) return wk
  const mm = await myMemory(word.toLowerCase(), signal)
  return { meaning: cleanKo(mm.text) || mm.text, other: mm.alts, source: 'mymemory' }
}

/** onEarly: AI 뜻을 기다리는 동안 무료 뜻이 먼저 나오면 알려 준다(aiPending: true). 반환값은 AI 뜻(안 되면 무료 뜻 + 이유) */
export async function translateWordKo(word: string, sentence: string, signal?: AbortSignal, at?: number, onEarly?: (d: KoWord) => void): Promise<KoWord> {
  const { geminiKey, geminiModel } = getSettings()
  const ck = `${geminiKey ? geminiModel : 'mm'}|${word.toLowerCase()}|${sentence}|${at ?? ''}`
  const hit = wordCache.get(ck) ?? (geminiKey ? cacheGet<KoWord>(ck) : undefined)
  if (hit) return hit
  let note: string | undefined
  let freeP: Promise<KoWord> | undefined
  if (geminiKey) {
    let aiDone = false
    if (onEarly) {
      freeP = freeWordKo(word, sentence, at, signal)
      freeP.then((d) => !aiDone && !signal?.aborted && onEarly({ ...d, aiPending: true })).catch(() => {})
    }
    try {
      const prompt =
        `You are an English-Korean learner's dictionary. In the sentence below, explain the word "${word}".\n` +
        `Sentence: "${sentence || word}"\n` +
        `Return JSON only: {"base":"dictionary form of the word","pos":"품사 in Korean (e.g. 명사, 동사)",` +
        `"meaning":"뜻 in Korean as used in THIS sentence, short (2-8 words)","other":["up to 2 other common Korean meanings, each short"]}`
      const j = await gemini(prompt, signal, undefined, 0)
      aiDone = true
      const meaning = str(j.meaning)
      if (!meaning) throw new AiError('other', 'AI가 뜻을 돌려주지 않았어요.')
      const other = Array.isArray(j.other) ? j.other.map(str).filter(Boolean).slice(0, 2) : []
      const out: KoWord = { meaning, other, pos: str(j.pos) || undefined, source: 'gemini' }
      wordCache.set(ck, out)
      cachePut(ck, out)
      return out
    } catch (e) {
      aiDone = true
      if ((e as Error).name === 'AbortError') throw e
      note = noteFor(e)
    }
  }
  const out: KoWord = { ...(await (freeP ?? freeWordKo(word, sentence, at, signal))), note }
  if (!note) wordCache.set(ck, out) // AI가 안 돼서 나온 무료 뜻은 다음에 다시 AI로 물어보게 기억하지 않는다
  return out
}

/** 여러 단어로 이뤄진 구절(구동사 · 숙어 · 연어 등)의 뜻을 그 문장 속에서의 의미로 풀이한다 */
export async function translatePhraseKo(phrase: string, sentence: string, signal?: AbortSignal): Promise<KoWord> {
  const { geminiKey, geminiModel } = getSettings()
  const ck = `p|${geminiKey ? geminiModel : 'mm'}|${phrase.toLowerCase()}|${sentence}`
  const hit = wordCache.get(ck) ?? (geminiKey ? cacheGet<KoWord>(ck) : undefined)
  if (hit) return hit
  let note: string | undefined
  if (geminiKey) {
    try {
      const prompt =
        `You are an English-Korean learner's dictionary. The learner selected the expression "${phrase}" in the sentence below. Explain what this whole expression means in THIS sentence.\n` +
        `Sentence: "${sentence || phrase}"\n` +
        `Return JSON only: {"type":"kind of expression in Korean (e.g. 구동사, 숙어, 연어, 구)","meaning":"뜻 in Korean as used in THIS sentence, short natural phrasing (2-12 words)",` +
        `"en":"plain-English definition, under 15 words","other":["up to 2 other natural Korean ways to say it, each short"]}`
      const j = await gemini(prompt, signal, undefined, 0)
      const meaning = str(j.meaning)
      if (!meaning) throw new AiError('other', 'AI가 뜻을 돌려주지 않았어요.')
      const other = Array.isArray(j.other) ? j.other.map(str).filter(Boolean).slice(0, 2) : []
      const out: KoWord = { meaning, other, pos: str(j.type) || '구절', en: str(j.en) || undefined, source: 'gemini' }
      wordCache.set(ck, out)
      cachePut(ck, out)
      return out
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      note = noteFor(e)
    }
  }
  const mm = await myMemory(phrase.toLowerCase(), signal)
  const out: KoWord = {
    meaning: cleanKo(mm.text) || mm.text,
    other: mm.alts,
    pos: '구절',
    source: 'mymemory',
    note: `${note ? `${note} ` : ''}구절은 무료 자동번역이 문장 속 뜻과 다를 수 있어요. 설정에 Gemini 키를 넣으면 문장 속 뜻으로 풀이해요.`,
  }
  wordCache.set(ck, out)
  return out
}

/** Wiktionary 번역표에서 한국어 뜻을 찾는다(원형 후보를 차례로). 못 찾거나 접속이 안 되면 null. */
const STOP = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'for', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'by', 'with', 'as', 'it', 'its', 'that', 'this', 'which', 'from', 'one', 'who', 'what', 'his', 'her', 'their', 'not', 'no', 'would', 'will', 'can', 'do', 'does', 'did'])
const contentWords = (s: string) => (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w))

/** 풀이(영어)와 문장이 겹치는 낱말 수(Lesk식). 같은 품사 안에서 문장과 더 어울리는 풀이를 앞으로 올리는 데 쓴다 */
function overlap(sentence: string, d: { def: string; example?: string }): number {
  const ctx = new Set(contentWords(sentence))
  return contentWords(`${d.def} ${d.example ?? ''}`).filter((w) => ctx.has(w)).length
}

/**
 * 무료 한국어 뜻 목록: Wiktionary 번역표 + (번역표에 없는 품사는) 영어 풀이를 자동번역해 채운다.
 * 문장에서 쓰인 품사(짐작)에 맞는 뜻부터, 같은 품사 안에서는 문장과 어울리는 풀이부터 놓고, 나머지 뜻도 이어서 보여 준다.
 */
async function koSenses(word: string, sentence: string, at: number | undefined, signal?: AbortSignal): Promise<KoWord | null> {
  const hint = sentence ? guessPos(sentence, at ?? Math.max(0, sentence.toLowerCase().indexOf(word.toLowerCase()))) : null
  let wiki: KoSense[] = []
  try {
    for (const c of candidates(word).slice(0, 4)) {
      const s = await lookupKoTranslations(c)
      if (s.length) {
        wiki = s
        break
      }
    }
  } catch {
    /* 접속 문제 등 */
  }
  // 영어 풀이로 번역표에 없는 품사를 채운다(전체 모드에서만: 단어 카드)
  const extra: KoSense[] = []
  if (at !== undefined) {
    try {
      const dict = await lookupDictionary(word, signal)
      const have = new Set(wiki.map((s) => s.pos).filter(Boolean))
      const need: { pos: string; def: string }[] = []
      for (const m of dict?.meanings ?? []) {
        if (have.has(m.pos)) continue
        const defs = m.defs.map((d, i) => ({ d, i, o: overlap(sentence, d) })).sort((x, y) => y.o - x.o || x.i - y.i).slice(0, 2)
        for (const { d } of defs) need.push({ pos: m.pos, def: d.def })
      }
      const got = await Promise.all(
        need.slice(0, 4).map((n) =>
          myMemory(n.def.slice(0, 300), signal)
            .then((r): KoSense => ({ gloss: n.def, ko: [r.text], pos: n.pos, machine: true }))
            .catch(() => null),
        ),
      )
      for (const g of got) if (g) extra.push(g)
    } catch {
      /* 사전을 못 받으면 번역표만 */
    }
  }
  const all = [...wiki, ...extra]
  if (!all.length) return null
  const rank = (s: KoSense) => (hint && s.pos ? (hint as string[]).indexOf(s.pos) : -1)
  const ordered = hint ? [...all].sort((a, b) => (rank(a) < 0 ? 99 : rank(a)) - (rank(b) < 0 ? 99 : rank(b))) : all
  const first = ordered[0].ko.slice(0, 2).join(', ')
  const rest = [...new Set(ordered.flatMap((s) => s.ko))].filter((k) => !first.includes(k)).slice(0, 4)
  return { meaning: first, other: rest, pos: ordered[0].pos ? POS_KO[ordered[0].pos] : undefined, source: 'wiktionary', senses: ordered.slice(0, 8) }
}

export async function translateSentenceKo(text: string, signal?: AbortSignal): Promise<KoSentence> {
  const { geminiKey, geminiModel } = getSettings()
  const ck = `${geminiKey ? geminiModel : 'mm'}|${text}`
  const hit = sentCache.get(ck) ?? (geminiKey ? cacheGet<KoSentence>(ck) : undefined)
  if (hit) return hit
  let note: string | undefined
  if (geminiKey) {
    try {
      const prompt =
        `Translate the English text into natural, fluent Korean the way a skilled human translator would, ` +
        `faithful to the meaning and tone, without translationese.\nText: "${text}"\nReturn JSON only: {"ko":"..."}`
      const j = await gemini(prompt, signal, undefined, 0)
      const ko = str(j.ko)
      if (!ko) throw new AiError('other', 'AI가 해석을 돌려주지 않았어요.')
      const out: KoSentence = { ko, source: 'gemini' }
      sentCache.set(ck, out)
      cachePut(ck, out)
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

/** 8초가 넘으면 느린 모델로 보고 더 빠른 모델을 찾아 본다(단어 카드는 그동안 무료 뜻을 먼저 보여 준다) */
const SLOW_MS = 8_000

/** 설정 화면의 「키 확인」. 키가 되는지 보고, 응답 속도도 잰다.
 *  - 지금 모델이 안 되면 이 키로 쓸 수 있는 다른 모델을 찾아 바꿔 본다.
 *  - 되더라도 응답이 느려서(4초 넘음) 실제 요청이 5초 제한에 걸릴 것 같으면 더 빠른 모델(lite 먼저)을 찾아 바꾼다.
 *  쓴 모델 이름과 응답 시간(ms)을 돌려준다. */
export async function testGemini(): Promise<{ model: string; switched: boolean; ms: number; why?: 'error' | 'slow'; slow?: boolean; prevMs?: number }> {
  clearAiBlock() // 「키 확인」은 쉬는 중이어도 실제로 시험한다
  const ask = async (model?: string, retries = 2, limit = 20_000): Promise<number> => {
    const t0 = performance.now()
    const j = await gemini('Return JSON only: {"ko":"안녕"} (translate "hello" to Korean).', undefined, model, retries, limit)
    if (!str(j.ko)) throw new AiError('other', 'AI 응답이 비어 있어요.')
    return Math.round(performance.now() - t0)
  }
  const candidates = async (cur: string): Promise<string[]> => {
    const all = (await listFlashModels()).filter((n) => n !== cur)
    // 응답이 빠른 lite 계열을 먼저
    return [...all.filter((n) => /lite/.test(n)), ...all.filter((n) => !/lite/.test(n))].slice(0, 4)
  }
  const cur = getSettings().geminiModel
  try {
    let ms = await ask()
    if (ms <= SLOW_MS) return { model: cur, switched: false, ms }
    // 첫 응답은 연결을 맺느라 느릴 수 있어서 한 번 더 재 본다
    try {
      ms = Math.min(ms, await ask(undefined, 0, 12_000))
    } catch {
      /* 첫 결과를 그대로 쓴다 */
    }
    if (ms <= SLOW_MS) return { model: cur, switched: false, ms }
    try {
      for (const n of await candidates(cur)) {
        try {
          const m2 = await ask(n, 0, 12_000)
          if (m2 <= SLOW_MS) return { model: n, switched: true, ms: m2, why: 'slow', prevMs: ms }
        } catch (e) {
          if (e instanceof AiError && e.kind === 'network') break
        }
      }
    } catch {
      /* 목록을 못 받으면 아래에서 느리다고만 알린다 */
    }
    return { model: cur, switched: false, ms, slow: true }
  } catch (first) {
    if (!(first instanceof AiError) || first.kind === 'key' || first.kind === 'network') throw first
    let names: string[] = []
    try {
      names = (await candidates(cur)).slice(0, 4)
    } catch {
      throw first
    }
    for (const n of names) {
      try {
        const ms = await ask(n, 0)
        return { model: n, switched: true, ms, why: 'error' }
      } catch (e) {
        if (e instanceof AiError && e.kind === 'network') throw e
      }
    }
    throw new AiError(first.kind, `${first.message}${names.length ? ` 다른 모델(${names.join(', ')})도 시험했지만 안 됐어요.` : ''}`)
  }
}

// ---- 문장 지도(문장 구조 분석) ---------------------------------------------------------------
/** 구조 분석은 해석보다 답이 길고 따져 볼 게 많아서 더 오래 기다리고, 조금 생각하게 한다 */
const MAP_TIMEOUT_MS = 40_000
const MAP_THINK = 1024
const mapCache = new Map<string, SentenceMap>()

/** Gemini 키가 있을 때만 된다(무료 자동번역으로는 구조 분석을 못 한다). 키가 없으면 AiError('key') */
export async function analyzeSentence(text: string, signal?: AbortSignal): Promise<SentenceMap> {
  const { geminiKey, geminiModel } = getSettings()
  if (!geminiKey) throw new AiError('key', '문장 분석은 설정에 Gemini 키가 있어야 해요.')
  const ck = `map1|${geminiModel}|${text}`
  const hit = mapCache.get(ck) ?? cacheGet<SentenceMap>(ck)
  if (hit) return hit
  const j = await gemini(mapPrompt(text), signal, undefined, 1, MAP_TIMEOUT_MS, MAP_THINK)
  const out = normalizeMap(j, text)
  if (!out) throw new AiError('other', 'AI가 문장 구조를 제대로 돌려주지 않았어요.')
  mapCache.set(ck, out)
  cachePut(ck, out)
  return out
}

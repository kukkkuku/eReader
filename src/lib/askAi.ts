// 고른 문구를 AI 앱(Claude · ChatGPT · Gemini 등)으로 보낸다. 앱 안에서 직접 답하지 않고, 각자 쓰는 앱의 구독으로 답을 받게 한다.
//  - 아이폰 앱: 아이폰 공유 창(설치된 AI 앱이 다 뜬다)
//  - 웹: 브라우저 공유(navigator.share)가 있으면 그것, 없으면 질문을 복사하고 AI 사이트를 연다
import { canShareNative, shareNative } from './nativeBridge'
import { MAP_ASK } from './sentenceMap'

export interface AskQuestion {
  id: string
  label: string
  /** AI에게 보내는 질문(한국어로 답해 달라고 한다) */
  ask: string
}

export const ASK_QUESTIONS: AskQuestion[] = [
  { id: 'easy', label: '쉽게 풀어 줘', ask: '이 표현과 문장이 무슨 뜻인지 쉽게 풀어 설명해 주세요.' },
  { id: 'grammar', label: '문법 구조', ask: '이 문장의 문법 구조를 차근차근 설명해 주세요(주어 · 동사 · 수식 관계 등).' },
  { id: 'map', label: '문장 지도', ask: MAP_ASK },
  { id: 'nuance', label: '뉘앙스', ask: '이 문맥에서 이 표현이 주는 뉘앙스와 느낌을 설명해 주세요. 비슷한 말과 어떻게 다른지도요.' },
  { id: 'use', label: '써먹을 예문', ask: '이 표현을 내가 일상 대화나 글에서 쓸 수 있는 자연스러운 예문 3개를 해석과 함께 알려 주세요.' },
]

export interface AskInput {
  phrase: string
  sentence?: string
  bookTitle?: string
  question: string
}

/** AI에게 보낼 글 하나로 묶는다 */
export function buildAskText({ phrase, sentence, bookTitle, question }: AskInput): string {
  const lines = ['영어 원서를 읽다가 궁금한 게 생겼어요. 한국어로 답해 주세요.', '']
  if (bookTitle) lines.push(`책: ${bookTitle}`)
  lines.push(`고른 표현: "${phrase.trim()}"`)
  if (sentence && sentence.trim() && sentence.trim() !== phrase.trim()) lines.push(`문장: "${sentence.trim()}"`)
  lines.push('', `질문: ${question.trim()}`)
  return lines.join('\n')
}

/** 웹에서 공유 창이 없을 때 여는 AI 사이트. q로 질문을 미리 채운다(사이트가 지원하지 않으면 붙여넣기) */
export const AI_SITES = [
  { id: 'claude', name: 'Claude', url: (t: string) => `https://claude.ai/new?q=${encodeURIComponent(t)}` },
  { id: 'chatgpt', name: 'ChatGPT', url: (t: string) => `https://chatgpt.com/?q=${encodeURIComponent(t)}` },
  { id: 'gemini', name: 'Gemini', url: () => 'https://gemini.google.com/app' },
] as const

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * 보낸다. 'shared' = 공유 창을 열었다, 'pick' = 공유 창이 없어 사이트를 골라야 한다(질문은 복사해 두었다), 'cancel' = 공유 창을 닫았다
 */
export async function sendToAi(text: string): Promise<'shared' | 'pick' | 'cancel'> {
  // 공유 창이 글을 못 넘기는 앱도 있어서, 붙여넣을 수 있게 늘 복사해 둔다
  await copy(text)
  if (canShareNative()) {
    shareNative(text)
    return 'shared'
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancel'
    }
  }
  return 'pick'
}

// ---- 어느 AI에게 보낼지(고른 AI가 아이콘으로 보이고, 누르면 바꾼다) -------------------------------------------
export interface AskAi {
  id: string
  name: string
  /** 아이콘 자리에 쓰는 짧은 글자 */
  mark: string
  /** 그 AI를 바로 여는 주소. 없으면 아이폰 공유 창으로 보낸다 */
  url?: (t: string) => string
}
const withQ = (base: string, t: string) => {
  const q = encodeURIComponent(t)
  // 주소에 담기엔 너무 길면 비워서 열고 붙여넣게 한다(질문은 늘 복사해 둔다)
  return q.length <= 6000 ? `${base}?q=${q}` : base
}
export const ASK_AIS: AskAi[] = [
  { id: 'share', name: '공유 창', mark: 'AI' },
  { id: 'claude', name: 'Claude', mark: 'C', url: (t) => withQ('https://claude.ai/new', t) },
  { id: 'chatgpt', name: 'ChatGPT', mark: 'GPT', url: (t) => withQ('https://chatgpt.com/', t) },
  { id: 'gemini', name: 'Gemini', mark: 'Gem', url: () => 'https://gemini.google.com/app' },
]
const AI_KEY = 'er-ask-ai'
const COUNT_KEY = 'er-ask-count'
const PENDING_KEY = 'er-ask-pending'
const read = <T,>(k: string, empty: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) || 'null') as T | null) ?? empty
  } catch {
    return empty
  }
}
const write = (k: string, v: unknown) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* 저장 못 해도 이번엔 그대로 쓴다 */
  }
}
export function getAskAi(): AskAi {
  const id = read<string>(AI_KEY, 'share')
  return ASK_AIS.find((a) => a.id === id) ?? ASK_AIS[0]
}
export function setAskAi(id: string): void {
  write(AI_KEY, id)
}
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}
/** 오늘 AI마다 몇 번 보냈는지(돌아가며 쓸 때 보려고) */
export function askCounts(): Record<string, number> {
  const v = read<{ day: string; n: Record<string, number> }>(COUNT_KEY, { day: '', n: {} })
  return v.day === today() ? v.n : {}
}
function bumpCount(id: string) {
  const n = askCounts()
  write(COUNT_KEY, { day: today(), n: { ...n, [id]: (n[id] ?? 0) + 1 } })
}

/** 보내 놓고 아직 답을 가져오지 않은 질문(한 번에 하나) */
export interface PendingAsk {
  bookId: string
  para?: number
  start?: number
  end?: number
  page?: number
  phrase: string
  sentence: string
  q: string
  ask: string
  /** 보낸 글 전체(답 대신 질문을 붙여넣었는지 가려내려고) */
  sent: string
  by: string
  at: number
}
export const getPending = (): PendingAsk | null => read<PendingAsk | null>(PENDING_KEY, null)
export const setPending = (p: PendingAsk | null): void => write(PENDING_KEY, p)

/**
 * 고른 AI로 보낸다. 'opened' = 그 AI를 열었다, 'shared' = 공유 창을 열었다, 'pick' = 공유 창이 없어 사이트를 골라야 한다, 'cancel' = 공유 창을 닫았다
 */
export async function sendVia(ai: AskAi, text: string): Promise<'opened' | 'shared' | 'pick' | 'cancel'> {
  if (!ai.url) {
    const r = await sendToAi(text)
    if (r !== 'cancel') bumpCount(ai.id)
    return r
  }
  await copy(text)
  bumpCount(ai.id)
  const url = ai.url(text)
  // 아이폰 앱: 앱 밖 주소는 사파리(또는 그 AI 앱)로 넘어간다. 웹: 새 창
  if (canShareNative()) window.location.href = url
  else window.open(url, '_blank', 'noopener')
  return 'opened'
}

const flat = (t: string) => t.replace(/\s+/g, ' ').trim()
/** 붙여넣은 글이 답으로 쓸 만한지. 못 쓰면 이유(화면에 그대로 보여 준다) */
export function checkAnswer(text: string, pending: PendingAsk | null): string {
  const t = flat(text)
  if (!t) return '복사한 글이 없어요. AI의 답을 복사한 뒤 다시 눌러 주세요.'
  if (pending && flat(pending.sent) === t) return '보낸 질문이 그대로 복사돼 있어요. AI의 답을 복사한 뒤 다시 눌러 주세요.'
  return ''
}
/** 답에서 꾸밈 기호(#, **, ` 등)를 걷어 내 읽기 좋게 한다. 줄 나눔은 그대로 둔다 */
export function tidyAnswer(text: string): string {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s{0,3}#{1,6}\s+/, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^\s*[-*•]\s+/, '· ')
        .trimEnd(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

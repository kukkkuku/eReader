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

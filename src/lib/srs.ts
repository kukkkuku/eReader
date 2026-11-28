// 간격 반복 복습(라이트너 상자). 칸이 올라갈수록 다음 복습까지 간격이 길어진다.
import type { WordRecord } from './types'

const DAY = 86_400_000
/** 칸 0~5가 「맞혔을 때」 다음 복습까지의 간격(일). 0칸은 10분 뒤. */
const DAYS = [0, 1, 3, 7, 14, 30]
const TEN_MIN = 10 * 60_000

export type Grade = 'again' | 'hard' | 'good'

export const boxOf = (w: WordRecord) => w.box ?? 0
export const dueOf = (w: WordRecord) => w.due ?? w.savedAt
export const isDue = (w: WordRecord, now: number) => dueOf(w) <= now
export const isNew = (w: WordRecord) => !w.reps
export const isMastered = (w: WordRecord) => boxOf(w) >= 4

export function grade(w: WordRecord, g: Grade, now: number): WordRecord {
  const box = boxOf(w)
  const base = { ...w, reps: (w.reps ?? 0) + 1, lastReviewed: now }
  if (g === 'again') return { ...base, box: 0, lapses: (w.lapses ?? 0) + 1, due: now + TEN_MIN }
  if (g === 'hard') {
    const b = Math.max(1, box)
    return { ...base, box: b, due: now + DAYS[b] * DAY }
  }
  const b = Math.min(5, box + 1)
  return { ...base, box: b, due: now + DAYS[b] * DAY }
}

/** 오늘 복습할 단어: 기한이 지난 것을 오래된 순으로, 새 단어는 뒤에. */
export function dueQueue(words: WordRecord[], now: number, limit = 20): WordRecord[] {
  const due = words.filter((w) => isDue(w, now))
  const old = due.filter((w) => !isNew(w)).sort((a, b) => dueOf(a) - dueOf(b))
  const fresh = due.filter(isNew).sort((a, b) => a.savedAt - b.savedAt)
  return [...old, ...fresh].slice(0, limit)
}

export function nextDueText(words: WordRecord[], now: number): string {
  const future = words.filter((w) => !isDue(w, now)).map(dueOf)
  if (!future.length) return ''
  const next = Math.min(...future)
  const mins = Math.ceil((next - now) / 60_000)
  if (mins < 60) return `${mins}분 뒤`
  const hours = Math.ceil(mins / 60)
  if (hours < 24) return `${hours}시간 뒤`
  return `${Math.ceil(hours / 24)}일 뒤`
}

/** 빈칸 채우기에서 사용자가 써야 하는 정답(구동사면 문장에서 쓰인 동사 + 불변사, 아니면 누른 단어) */
export function answerOf(w: WordRecord): string {
  return w.phraseWords && w.phraseWords.length > 1 ? w.phraseWords.join(' ') : w.tapped
}

/** 문장에서 정답을 ____ 로 가린다. 구동사는 붙어 있으면 한 칸, 목적어가 끼어 있으면 동사 · 불변사를 각각 가린다. */
export function blankOut(sentence: string, w: WordRecord): string {
  const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const ws = w.phraseWords
  if (ws && ws.length > 1 && w.tapped !== ws.join(' ')) {
    const slice = w.tapped
    const at = sentence.toLowerCase().indexOf(slice.toLowerCase())
    if (at >= 0) {
      const inner = slice
        .replace(new RegExp('^' + escape(ws[0]), 'i'), '_____')
        .replace(new RegExp(escape(ws[ws.length - 1]) + '$', 'i'), '_____')
      return sentence.slice(0, at) + inner + sentence.slice(at + slice.length)
    }
  }
  return sentence.replace(new RegExp(escape(w.tapped), 'i'), '_____')
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z\u00C0-\u024F'’-]/g, '').replace(/’/g, "'")

/** 빈칸 정답 확인: 눌렀던 모양이나 원형 어느 쪽이든 맞는 것으로 본다 */
export function isCorrect(input: string, w: WordRecord): boolean {
  const a = norm(input)
  return !!a && (a === norm(answerOf(w)) || a === norm(w.tapped) || a === norm(w.word))
}

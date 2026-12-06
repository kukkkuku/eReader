import type { Note, NoteColor, PostitColor } from './types'

export const COLOR_CLS: Record<Exclude<NoteColor, 'none'>, string> = {
  yellow: 'bg-yellow-300',
  green: 'bg-green-300',
  pink: 'bg-pink-300',
  blue: 'bg-blue-300',
}
export const COLOR_KO: Record<Exclude<NoteColor, 'none'>, string> = { yellow: '노랑', green: '초록', pink: '분홍', blue: '파랑' }

/** 포스트잇(메모) 색: 종이색 · 색 고르는 동그라미 · 이름. Tailwind 클래스는 글자 그대로 적어야 빌드에 잡힌다. */
export const POSTIT_COLORS: PostitColor[] = ['yellow', 'pink', 'red', 'blue', 'purple', 'green']
export const POSTIT: Record<PostitColor, { ko: string; paper: string; dot: string }> = {
  yellow: { ko: '노랑', paper: 'bg-yellow-200', dot: 'bg-yellow-300' },
  pink: { ko: '분홍', paper: 'bg-pink-200', dot: 'bg-pink-300' },
  red: { ko: '빨강', paper: 'bg-rose-300', dot: 'bg-rose-400' },
  blue: { ko: '하늘', paper: 'bg-sky-200', dot: 'bg-sky-300' },
  purple: { ko: '보라', paper: 'bg-indigo-300', dot: 'bg-indigo-400' },
  green: { ko: '초록', paper: 'bg-lime-200', dot: 'bg-lime-300' },
}

/** 이 메모의 포스트잇 색: 직접 고른 색, 없으면 예전 메모는 형광펜 색을 따르고(초록 · 분홍 · 파랑 · 노랑), 그것도 없으면 노랑 */
export function postitOf(n: Pick<Note, 'postit' | 'color'>): PostitColor {
  if (n.postit) return n.postit
  return n.color === 'none' ? 'yellow' : n.color === 'blue' ? 'blue' : n.color
}

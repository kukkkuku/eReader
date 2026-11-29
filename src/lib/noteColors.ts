import type { NoteColor } from './types'

export const COLOR_CLS: Record<Exclude<NoteColor, 'none'>, string> = {
  yellow: 'bg-yellow-300',
  green: 'bg-green-300',
  pink: 'bg-pink-300',
  blue: 'bg-blue-300',
}
export const COLOR_KO: Record<Exclude<NoteColor, 'none'>, string> = { yellow: '노랑', green: '초록', pink: '분홍', blue: '파랑' }

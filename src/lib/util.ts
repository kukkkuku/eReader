/** 글자 수로 쪽수를 어림한다(읽기 화면에서 실제로 짠 뒤에는 정확한 값으로 바뀜) */
export function estimatePages(chars: number): number {
  return Math.max(1, Math.ceil(chars / 900))
}

export function titleFromFileName(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/_/g, ' ').trim() || '제목 없음'
}

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** 문단 글을 화면에 쓸 모양으로: 원본 줄바꿈을 그대로 두거나(keep), 줄을 이어 한 덩어리로(하이픈으로 끊긴 낱말도 잇는다) */
export function paraText(t: string, keep: boolean): string {
  if (!t || !t.includes('\n')) return t
  return keep ? t : t.replace(/-\n(?=[a-z])/g, '').replace(/\n/g, ' ')
}

/** 한국어 뜻 다듬기: 무료 자동번역이 「Sillily: 어리석은 방식으로.」처럼 영어 낱말 · 마침표를 붙여 돌려준 것을 뗀다 */
export function cleanKo(s?: string): string {
  let t = (s ?? '').trim()
  t = t.replace(/^[A-Za-z][A-Za-z'’ -]*:\s*/, '')
  if (t.length < 60) t = t.replace(/[.。]+$/, '')
  return t.trim()
}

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

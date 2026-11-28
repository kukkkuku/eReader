export interface TappedWord {
  /** 누른 단어 그대로(대소문자 유지) */
  word: string
  /** 단어가 들어 있는 문장 */
  sentence: string
  /** 문장 안에서 누른 단어가 시작하는 글자 위치(구동사 찾기에 씀) */
  index: number
  /** 문장이 글자 노드 안에서 시작하는 위치. 문장이 한 노드 안에 있을 때만(재배열 보기) 있다 */
  sentenceStart?: number
  /** 단어가 든 글자 노드(책 안의 위치를 알아내는 데 씀) */
  node: Text
  /** 단어가 화면에서 차지하는 자리(화면 기준 좌표) */
  rects: { left: number; top: number; width: number; height: number }[]
}

const isLetter = (c: string | undefined): boolean => !!c && /[A-Za-zÀ-ɏ]/.test(c)

/** 글자이거나, 글자 사이에 낀 아포스트로피 · 하이픈(don't, well-known) */
function isWordChar(t: string, i: number): boolean {
  const c = t[i]
  if (isLetter(c)) return true
  return (c === "'" || c === '’' || c === '-') && isLetter(t[i - 1]) && isLetter(t[i + 1])
}

function caretFromPoint(x: number, y: number): { node: Node; offset: number } | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  if (d.caretPositionFromPoint) {
    const p = d.caretPositionFromPoint(x, y)
    if (p) return { node: p.offsetNode, offset: p.offset }
  }
  if (d.caretRangeFromPoint) {
    const r = d.caretRangeFromPoint(x, y)
    if (r) return { node: r.startContainer, offset: r.startOffset }
  }
  return null
}

/** 단어(start~end)가 든 문장의 범위 [s, e) */
function sentenceSpan(text: string, start: number, end: number): { s: number; e: number } {
  let s = start
  while (s > 0) {
    const c = text[s - 1]
    if (c === '\u2029') break // 제목 · 문단이 바뀌는 자리
    if ((c === '.' || c === '!' || c === '?') && /\s/.test(text[s] ?? ' ')) break
    s--
  }
  let e = end
  while (e < text.length) {
    const c = text[e]
    if (c === '\u2029') break
    e++
    if (c === '.' || c === '!' || c === '?') {
      // 닫는 따옴표까지 문장에 포함
      while (e < text.length && /["”’')\]]/.test(text[e])) e++
      if (e >= text.length || /\s/.test(text[e])) break
    }
  }
  return { s, e }
}

/** 문장과, 그 안에서 단어가 시작하는 위치 · 문장이 text 안에서 시작하는 위치 */
export function sentenceWithIndex(text: string, start: number, end: number): { sentence: string; index: number; sentenceStart: number } {
  const { s, e } = sentenceSpan(text, start, end)
  const raw = text.slice(s, e).replace(/\u2029/g, '')
  const lead = raw.length - raw.trimStart().length
  return { sentence: raw.trim(), index: start - s - lead, sentenceStart: s + lead }
}

export function sentenceAround(text: string, start: number, end: number): string {
  return sentenceWithIndex(text, start, end).sentence
}

/** 화면의 (x, y)에 있는 영어 단어를 찾는다. 단어 위가 아니면 null. container 안의 글자만 본다. */
export function wordAtPoint(
  x: number,
  y: number,
  container: HTMLElement,
  /** 글자 조각이 줄 단위로 쪼개진 곳(원본 PDF)에서 문장 전체를 구하는 함수 */
  contextOf?: (node: Text, start: number, end: number) => { sentence: string; index: number } | undefined,
): TappedWord | null {
  const caret = caretFromPoint(x, y)
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE || !container.contains(caret.node)) return null
  const text = caret.node.textContent ?? ''
  const o = caret.offset
  let idx = -1
  if (o < text.length && isWordChar(text, o)) idx = o
  else if (o > 0 && isWordChar(text, o - 1)) idx = o - 1
  if (idx < 0) return null
  let start = idx
  let end = idx + 1
  while (start > 0 && isWordChar(text, start - 1)) start--
  while (end < text.length && isWordChar(text, end)) end++

  const range = document.createRange()
  range.setStart(caret.node, start)
  range.setEnd(caret.node, end)
  const rects = Array.from(range.getClientRects())
  // 단어 글자 위(약간의 여유 포함)를 눌렀을 때만 인정 — 빈 곳을 눌렀는데 가까운 단어가 잡히는 것을 막는다
  const hit = rects.some((r) => x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 10 && y <= r.bottom + 10)
  if (!hit) return null
  const ctx = contextOf?.(caret.node as Text, start, end)
  const local = ctx ? null : sentenceWithIndex(text, start, end)
  return {
    word: text.slice(start, end),
    sentence: (ctx?.sentence ?? local!.sentence).replace(/\n/g, ' '),
    index: ctx?.index ?? local!.index,
    sentenceStart: local?.sentenceStart,
    node: caret.node as Text,
    rects: rects.map((r) => ({ left: r.left, top: r.top, width: r.width, height: r.height })),
  }
}

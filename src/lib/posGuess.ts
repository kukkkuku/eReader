// 문장 속에서 누른 단어가 어떤 품사로 쓰였는지 앞뒤 단어를 보고 대략 짐작한다(확실한 경우만).
// 예: "would dare to appropriate Voltaire's verse" 의 appropriate = 동사(앞에 to) → 형용사 뜻(적절한)이 아니라 동사 뜻(도용하다)을 먼저 보여 주기 위해.
export type Pos = 'verb' | 'noun' | 'adjective' | 'adverb'

export const POS_KO: Record<string, string> = { verb: '동사', noun: '명사', adjective: '형용사', adverb: '부사' }

const MODALS = new Set(['will', 'would', 'can', 'could', 'shall', 'should', 'may', 'might', 'must', 'do', 'does', 'did', "don't", "doesn't", "didn't", 'cannot', "won't", "wouldn't", "couldn't", "shouldn't", "can't", 'dare', 'let', 'help', 'make', 'made'])
const SUBJECTS = new Set(['i', 'you', 'we', 'they', 'he', 'she', 'it', 'who'])
const DETERMINERS = new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'our', 'their', 'its', 'some', 'any', 'no', 'every', 'each', 'another'])
const BE = new Set(['is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', "isn't", "aren't", "wasn't", "weren't", 'seems', 'seem', 'seemed', 'become', 'became', 'looks', 'look', 'feel', 'feels'])

/** 가능성이 높은 품사 순서(없으면 null) */
export function guessPos(sentence: string, charIndex: number): Pos[] | null {
  const re = /[A-Za-z]+(?:['’][A-Za-z]+)*/g
  const toks: { w: string; s: number; e: number }[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(sentence))) toks.push({ w: m[0].toLowerCase().replace(/’/g, "'"), s: m.index, e: m.index + m[0].length })
  const t = toks.findIndex((k) => charIndex >= k.s && charIndex < k.e)
  if (t < 0) return null
  const cur = toks[t]
  const prev = t > 0 && /^[\s]+$/.test(sentence.slice(toks[t - 1].e, cur.s)) ? toks[t - 1].w : ''
  const after = sentence.slice(cur.e).trimStart()[0] ?? ''
  if (cur.w.length > 4 && cur.w.endsWith('ly')) return ['adverb']
  if (prev === 'to' && after && !/[.,;:!?)”"’']/.test(after)) return ['verb']
  if (MODALS.has(prev) || SUBJECTS.has(prev)) return ['verb']
  if (DETERMINERS.has(prev)) return ['noun', 'adjective']
  if (BE.has(prev)) return /(ed|en)$/.test(cur.w) ? ['verb', 'adjective'] : ['adjective', 'noun']
  return null
}

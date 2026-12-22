// 문장 지도: 영어 문장을 「뼈대(주어 · 동사 · 목적어/보어) + 거품(꾸밈말)」으로 나눠 칸 번호를 붙인다.
// 칸 번호와 덩어리 이름은 「영어 평서문 구조 지도」(에디의 영어 연구소)를 그대로 따른다.
//   [① 문두 수식어 거품] + ② 주어 [②-1 주어 뒤 형용사 거품] + ④ 동사 (+ ③ 중간 수식어 거품: 동사 앞 · 뒤)
//   + (⑤ 목적어 · 보어) [⑤-1 목적어 · 보어 뒤 형용사 거품] + [⑥ 문미 수식어 거품]
//   ②-2 · ⑤-2 = 동명사 · to부정사 꼬리: 주어나 목적어 · 보어가 동명사 · to부정사일 때 거기에 덧붙는 말(목적어 · 보어 · 부사구)
//   색: 뼈대(② ⑤) 파랑 · 동사(④) 빨강 · 수식어 거품(① ③ ⑥) 주황 · 형용사 거품(②-1 ⑤-1) 초록 · 꼬리(②-2 ⑤-2) 남색
// 그 밖에 이어 주는 말(link: 문장과 문장을 잇는 and · but · so 등)과 덧붙인 말(extra: 동격 · 삽입구)을 둔다.
// that절 · 관계사절처럼 안에 문장이 또 있으면 inner에 「한 바퀴 더」 같은 칸 번호로 나눠 담는다.

export type MapSlot = '1' | '2' | '2-1' | '2-2' | '3' | '4' | '5' | '5-1' | '5-2' | '6' | 'link' | 'extra'
/** 지도에 놓인 차례(문장이 지나가는 길) */
export const ROUTE: MapSlot[] = ['1', '2', '2-1', '2-2', '3', '4', '5', '5-1', '5-2', '6']

export interface MapChunk {
  text: string
  slot: MapSlot
  /** 덩어리 종류(한국어, 지도에 적힌 이름): 명사 · 동명사 · be동사 · 전치사구 · 분사 · 관계사절 · 빈도 부사 … */
  kind: string
  /** ⑤: 목적어 · 보어 · 간접목적어 · 직접목적어 · 목적격보어 / 꼬리(②-2 ⑤-2): 목적어 · 보어 · 부사구 */
  role?: string
  /** ④ 동사: 12시제 중 무엇인지(현재 단순 · 과거 진행 · 현재 완료 …) · 능동태/수동태 */
  tense?: string
  voice?: string
  /** 덩어리 뜻(한국어, 짧게) */
  ko?: string
  /** 안에 문장이 또 있거나(that절 · 관계사절 · 부사절) 동격처럼 속을 더 나눌 수 있을 때 */
  inner?: MapChunk[]
}

export interface SentenceMap {
  chunks: MapChunk[]
  /** 예: 2형식 S+V+C */
  form: string
  skeleton: string
  skeletonKo: string
  /** 진짜 동사(종속절 안의 것도 포함) */
  verbs: string[]
  /** 절과 절을 잇는 말(접속사 · 관계사 · that). 명사끼리 잇는 and는 넣지 않는다 */
  links: string[]
  /** 앞에서부터 덩어리로 읽은 해석. 덩어리마다 하나 */
  reading: string[]
  /** 헷갈리기 쉬운 곳 짚기(최대 3개) */
  traps: string[]
  /** 생략된 that 등 동사 세기 설명이 필요하면 */
  countNote?: string
}

export const SLOT_INFO: Record<MapSlot, { num: string; name: string; group: 'bone' | 'verb' | 'adv' | 'adj' | 'tail' | 'link' | 'extra' }> = {
  '1': { num: '①', name: '문두 수식어 거품', group: 'adv' },
  '2': { num: '②', name: '주어', group: 'bone' },
  '2-1': { num: '②-1', name: '주어 뒤 형용사 거품', group: 'adj' },
  '2-2': { num: '②-2', name: '동명사·to부정사 꼬리', group: 'tail' },
  '3': { num: '③', name: '중간 수식어 거품', group: 'adv' },
  '4': { num: '④', name: '동사', group: 'verb' },
  '5': { num: '⑤', name: '목적어·보어', group: 'bone' },
  '5-1': { num: '⑤-1', name: '목적어·보어 뒤 형용사 거품', group: 'adj' },
  '5-2': { num: '⑤-2', name: '동명사·to부정사 꼬리', group: 'tail' },
  '6': { num: '⑥', name: '문미 수식어 거품', group: 'adv' },
  link: { num: '', name: '이어 주는 말', group: 'link' },
  extra: { num: '', name: '덧붙인 말', group: 'extra' },
}

const SLOTS = new Set<string>(Object.keys(SLOT_INFO))

const EXAMPLE_SENTENCE = 'After school, the girl who lives next door usually enjoys reading books written for kids in the library.'
const EXAMPLE = {
  chunks: [
    { text: 'After school,', slot: '1', kind: '전치사구', ko: '방과 후에' },
    { text: 'the girl', slot: '2', kind: '명사', ko: '그 소녀는' },
    {
      text: 'who lives next door',
      slot: '2-1',
      kind: '관계사절',
      ko: '옆집에 사는',
      inner: [
        { text: 'who', slot: 'link', kind: '관계대명사', ko: '~하는' },
        { text: 'lives', slot: '4', kind: '일반동사', ko: '산다', tense: '현재 단순', voice: '능동태' },
        { text: 'next door', slot: '6', kind: '부사', ko: '옆집에' },
      ],
    },
    { text: 'usually', slot: '3', kind: '빈도 부사', ko: '보통' },
    { text: 'enjoys', slot: '4', kind: '일반동사', ko: '즐긴다', tense: '현재 단순', voice: '능동태' },
    { text: 'reading', slot: '5', kind: '동명사', role: '목적어', ko: '읽는 것을' },
    { text: 'books', slot: '5-2', kind: '명사', role: '목적어', ko: '책을' },
    { text: 'written for kids', slot: '5-1', kind: '분사', ko: '아이들을 위해 쓰인' },
    { text: 'in the library.', slot: '6', kind: '전치사구', ko: '도서관에서' },
  ],
  form: '3형식 S+V+O',
  skeleton: 'The girl enjoys reading books.',
  skeletonKo: '그 소녀는 책 읽는 것을 즐긴다.',
  verbs: ['lives', 'enjoys'],
  links: ['who'],
  reading: ['방과 후에,', '옆집에 사는 그 소녀는', '보통', '즐긴다', '아이들을 위해 쓰인 책을 읽는 것을', '도서관에서.'],
  traps: ['written은 앞에 be · have가 없고 문장의 진짜 동사 enjoys가 따로 있으니 동사가 아니라 「쓰인」(분사)이에요.', 'reading은 동사가 아니라 enjoys의 목적어인 동명사예요. books는 그 reading에 딸린 꼬리(목적어)예요.'],
}

/** Gemini에게 보낼 요청 */
export function mapPrompt(sentence: string): string {
  return [
    'You are an English grammar teacher for Korean adult learners. Analyse the sentence with the "English declarative sentence map" below.',
    'Map: [1 front modifier bubble] + 2 subject [2-1 adjective bubble after the subject] + 4 verb (+ 3 middle modifier bubble before/after the verb) + (5 object / complement) [5-1 adjective bubble after the object/complement] + [6 end modifier bubble]. 2 and 4 are the required skeleton, 5 is required by the verb, every bubble is optional.',
    'Split the sentence, left to right, into chunks that together cover every word in order (punctuation stays attached to the chunk before it). Give each chunk a slot and a "kind" taken from the list for that slot:',
    '"1" front modifier bubble. kind: 부사 (Suddenly,) / 접속부사 (However,) / 전치사구 (In the morning,) / 부사절 (When I got home,) / to부정사(부사적) (To pass the test,) / 분사구문 (Feeling tired,)',
    '"2" subject, core only. kind: 명사 / 대명사 / 명사구 (adjective + noun) / 명사절 / to부정사(명사적) / 동명사',
    '"2-1" adjective bubble right after the subject noun, modifying it. kind: 전치사구 (the man in the car) / to부정사(형용사적) (a way to save time) / 분사 (the boy singing there) / 관계사절 (the girl who lives here) / 형용사구 (a room full of books)',
    '"2-2" tail of a gerund or to-infinitive SUBJECT: the words that depend on it. kind as usual, role: 목적어 (Learning English) / 보어 (Becoming a doctor) / 부사구 (Walking in the park). The gerund or "to + verb" itself is the "2" chunk.',
    '"3" middle modifier bubble, a short adverb in one of three places (before a general verb: I always walk / after be: He is always late / between auxiliary and main verb: I have already eaten). kind: 빈도 부사 / 부정 부사 / 시간 부사 / 정도·강조 부사 / 확신·추측 부사',
    '"4" the finite verb of this clause with its auxiliaries (be/have + participle stays together). kind: be동사 / 일반동사 / 조동사+동사원형. Also give "tense" (one of the 12: 과거|현재|미래 + 단순|진행|완료|완료진행, e.g. "현재 진행") and "voice" (능동태 or 수동태).',
    '"5" object or complement required by the verb, core only. Give "role": 목적어 / 보어 / 간접목적어 / 직접목적어 / 목적격보어 (4형식 = 간접목적어 chunk then 직접목적어 chunk; 5형식 = 목적어 chunk then 목적격보어 chunk). kind: 명사 / 대명사 / 명사구 / 동명사 / to부정사(명사적) / 명사절 / 형용사 / 전치사구, and for 목적격보어 also to부정사(형용사적) / 동사원형 (only after causative or perception verbs) / 분사. A that-clause or wh-clause object is one "5" chunk with "inner".',
    '"5-1" adjective bubble right after the object/complement noun (or after a noun in its tail). kind: same list as "2-1".',
    '"5-2" tail of a gerund or to-infinitive OBJECT/COMPLEMENT: the words that depend on it. role: 목적어 (enjoy reading books / want to read books) / 보어 (want to become a doctor) / 부사구 (like walking in the park). The gerund or "to + verb" itself is the "5" chunk.',
    '"6" end modifier bubble. kind: 부사 (ran fast) / 전치사구 (at night) / to부정사(부사적) (came to see you) / 부사절 (because it rained) / 분사구문 (, smiling at me) / 비교구문 (taller than you)',
    '"link" = a word joining two clauses (and, but, so, or, because when not inside a bubble, relative pronoun or that at the start of an inner clause)',
    '"extra" = an appositive, parenthetical or other add-on explaining a nearby noun. Put its parts in "inner".',
    'Use "inner" (same chunk format, slots relative to that inner clause) for any chunk that contains its own clause (that-clause, relative clause, adverb clause) or that you split further. Inner chunks must cover the whole chunk text in order. Nest at most 2 levels.',
    'Two main clauses joined by and/but: give the second clause its own "2", "4", "5" chunks after a "link" chunk.',
    'Write kind, role, tense, voice, ko, form, skeletonKo, reading, traps, countNote in Korean, short and plain.',
    'form: sentence pattern of the main clause, one of "1형식 S+V", "2형식 S+V+C", "3형식 S+V+O", "4형식 S+V+IO+DO", "5형식 S+V+O+OC". skeleton: the main clause with every bubble (1, 2-1, 3, 5-1, 6) removed; keep 2-2 / 5-2 tails that are objects or complements and the inner skeleton of a that-clause object. skeletonKo: its translation.',
    'verbs: every finite verb in the sentence (main and subordinate), one word or verb group each. Gerunds, to-infinitives and participles are NOT verbs. links: every word that joins clauses (conjunctions, relative pronouns, that). Do NOT count and/or that only join nouns or phrases. If a that is omitted, say so in countNote.',
    'reading: natural Korean read front to back, one piece per top-level chunk group, like a learner reading in English order.',
    'traps: up to 3 spots a Korean learner would misread (a participle or gerund mistaken for the verb, "one" standing for a noun, a hyphenated adjective, etc.). Empty if none.',
    `Example for "${EXAMPLE_SENTENCE}":`,
    JSON.stringify(EXAMPLE),
    `Sentence: "${sentence}"`,
    'Return JSON only, with the same keys as the example.',
  ].join('\n')
}

const s = (v: unknown, max = 400): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const list = (v: unknown, n: number): string[] => (Array.isArray(v) ? v.map((x) => s(x, 300)).filter(Boolean).slice(0, n) : [])

function chunks(v: unknown, depth: number): MapChunk[] {
  if (!Array.isArray(v)) return []
  const out: MapChunk[] = []
  for (const raw of v.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const text = s(r.text, 600)
    const slot = s(r.slot)
    if (!text || !SLOTS.has(slot)) continue
    const c: MapChunk = { text, slot: slot as MapSlot, kind: s(r.kind, 30) }
    const ko = s(r.ko, 200)
    if (ko) c.ko = ko
    const role = s(r.role, 20)
    if (role) c.role = role
    const tense = s(r.tense, 20)
    if (tense) c.tense = tense
    const voice = s(r.voice, 10)
    if (voice) c.voice = voice
    if (depth < 2) {
      const inner = chunks(r.inner, depth + 1)
      if (inner.length > 1) c.inner = inner
    }
    out.push(c)
  }
  return out
}

/** AI가 준 값을 화면에 쓸 수 있는 모양으로 다듬는다. 쓸 수 없으면 null */
export function normalizeMap(j: Record<string, unknown>, sentence: string): SentenceMap | null {
  const cs = chunks(j.chunks, 0)
  if (!cs.length) return null
  // 덩어리가 원문과 너무 다르면(다른 문장을 분석함) 버린다
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '')
  const joined = norm(cs.map((c) => c.text).join(' '))
  const orig = norm(sentence)
  if (!orig || joined.length < orig.length * 0.6) return null
  const out: SentenceMap = {
    chunks: cs,
    form: s(j.form, 40),
    skeleton: s(j.skeleton),
    skeletonKo: s(j.skeletonKo),
    verbs: list(j.verbs, 12),
    links: list(j.links, 12),
    reading: list(j.reading, 16),
    traps: list(j.traps, 3),
  }
  const note = s(j.countNote, 200)
  if (note) out.countNote = note
  return out
}

/** 진짜 동사 수 = 이어 주는 말 수 + 1 이 맞는지 */
export function verbCountOk(m: SentenceMap): boolean {
  return m.verbs.length === m.links.length + 1
}

/** Gemini 키가 없을 때 AI 앱으로 보내는 질문(같은 지도 형식으로 답해 달라고 한다) */
export const MAP_ASK =
  '이 문장을 「영어 문장 지도」 방식으로 분석해 주세요. ' +
  '① 문두 수식어 거품 ② 주어 ②-1 주어 뒤 형용사 거품 ②-2 동명사·to부정사 꼬리 ③ 중간 수식어 거품 ④ 동사(시제 · 태) ⑤ 목적어·보어 ⑤-1 목적어·보어 뒤 형용사 거품 ⑤-2 동명사·to부정사 꼬리 ⑥ 문미 수식어 거품 칸에 덩어리를 차례로 넣고(표로), ' +
  'that절 · 관계사절이 있으면 그 안에서 한 바퀴 더 나눠 주세요. 그다음 거품을 걷어 낸 뼈대 한 줄과 몇 형식인지, ' +
  '진짜 동사 수 = 이어 주는 말 수 + 1 확인, 앞에서부터 덩어리로 읽은 해석, 헷갈리기 쉬운 곳(분사를 동사로 착각하는 곳 등)을 짚어 주세요.'

/** 질문 이름. 문장 구조를 묻는 질문은 이것 하나다(예전에는 「문장 지도」가 따로 있었다) */
export const MAP_Q = '문법 구조'
/** 문장 구조를 물은 답인지(예전 이름으로 저장된 것도) */
export const isMapQ = (q: string): boolean => q === MAP_Q || q === '문장 지도'

/**
 * AI 앱(Claude · ChatGPT · Gemini)으로 보내는 문장 지도 질문.
 * 표나 그림으로 답하게 하면 AI마다 모양이 다르고 복사하면 깨져서, 정해진 JSON으로만 받는다. 그림은 앱이 그린다
 */
export function mapAskText(sentence: string): string {
  return [
    '영어 원서를 읽다가 이 문장의 구조가 궁금해졌어요.',
    '아래 규칙대로 분석해서 JSON 하나만 코드 블록(```json)에 담아 답해 주세요. 표 · 그림 · 다른 설명은 쓰지 말아 주세요.',
    '(이 JSON을 제 영어 공부 앱에 붙여넣으면 앱이 문장 구조 그림으로 그려 줍니다. 끝까지 빠짐없이 써 주세요.)',
    '',
    mapPrompt(sentence.trim()),
    'Answer with exactly one ```json code block and nothing else. Do not draw a table or diagram.',
  ].join('\n')
}

/** 받아 온 글에서 문장 지도 JSON을 찾아 읽는다(앞뒤 설명 · 코드 블록 표시가 붙어 있어도 된다). 못 읽으면 null */
export function parseMapAnswer(text: string, sentence: string): SentenceMap | null {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  const raw = text.slice(a, b + 1)
  // 그대로 → 둥근 따옴표를 곧은 따옴표로 · 끝에 남은 쉼표 지우기 순으로 읽어 본다
  for (const t of [raw, raw.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, '$1')]) {
    try {
      const j = JSON.parse(t) as unknown
      if (j && typeof j === 'object' && !Array.isArray(j)) return normalizeMap(j as Record<string, unknown>, sentence)
    } catch {
      /* 다음 방법으로 */
    }
  }
  return null
}

/** 지도 JSON처럼 생겼는데 읽지 못한 글인지(답이 중간에 끊긴 경우를 가려낸다) */
export function looksLikeBrokenMap(text: string): boolean {
  return /"chunks"\s*:/.test(text)
}

/** 문장 지도를 글로 푼다(복사할 때) */
export function mapToText(m: SentenceMap): string {
  const row = (c: MapChunk, depth: number): string[] => {
    const info = SLOT_INFO[c.slot]
    const what = [c.role, c.kind || info.name, c.tense, c.voice === '수동태' ? c.voice : ''].filter(Boolean).join(' · ')
    const head = `${'  '.repeat(depth)}${info.num ? `${info.num} ` : ''}${what}: ${c.text}${c.ko ? ` (${c.ko})` : ''}`
    return [head, ...(c.inner ?? []).flatMap((x) => row(x, depth + 1))]
  }
  const out = m.chunks.flatMap((c) => row(c, 0))
  if (m.skeleton) out.push('', `뼈대${m.form ? `(${m.form})` : ''}: ${m.skeleton}${m.skeletonKo ? ` — ${m.skeletonKo}` : ''}`)
  if (m.verbs.length) out.push(`진짜 동사 ${m.verbs.length}개: ${m.verbs.join(' · ')} / 이어 주는 말 ${m.links.length}개${m.links.length ? `: ${m.links.join(' · ')}` : ''}`)
  if (m.reading.length) out.push(`앞에서부터 읽기: ${m.reading.join(' / ')}`)
  if (m.traps.length) out.push('헷갈리기 쉬운 곳:', ...m.traps.map((t) => `· ${t}`))
  return out.join('\n')
}

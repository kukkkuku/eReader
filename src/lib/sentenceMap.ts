// 문장 지도: 영어 문장을 「뼈대(주어 · 동사 · 목적어/보어) + 거품(꾸밈말)」으로 나눠 칸 번호를 붙인다.
// 칸 번호는 「영어 평서문 구조 지도」를 따른다.
//   ① 문두 수식어 거품   ② 주어   ②-1 주어 뒤 형용사 거품   ③ 중간 수식어 거품(동사 앞뒤 짧은 부사)
//   ④ 동사   ⑤ 목적어 · 보어   ⑤-1 목적어 · 보어 뒤 형용사 거품   ⑥ 문미 수식어 거품
// 그 밖에 이어 주는 말(link: 문장과 문장을 잇는 and · but · so 등)과 덧붙인 말(extra: 동격 · 삽입구)을 둔다.
// that절 · 관계사절처럼 안에 문장이 또 있으면 inner에 「한 바퀴 더」 같은 칸 번호로 나눠 담는다.

export type MapSlot = '1' | '2' | '2-1' | '3' | '4' | '5' | '5-1' | '6' | 'link' | 'extra'

export interface MapChunk {
  text: string
  slot: MapSlot
  /** 덩어리 종류(한국어, 짧게): 명사 · be동사 · 전치사구 · 분사 · 관계사절 · 명사절 · 동격 … */
  kind: string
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

export const SLOT_INFO: Record<MapSlot, { num: string; name: string; group: 'bone' | 'verb' | 'adv' | 'adj' | 'link' | 'extra' }> = {
  '1': { num: '①', name: '문두 거품', group: 'adv' },
  '2': { num: '②', name: '주어', group: 'bone' },
  '2-1': { num: '②-1', name: '주어 뒤 거품', group: 'adj' },
  '3': { num: '③', name: '중간 거품', group: 'adv' },
  '4': { num: '④', name: '동사', group: 'verb' },
  '5': { num: '⑤', name: '목적어·보어', group: 'bone' },
  '5-1': { num: '⑤-1', name: '목적어·보어 뒤 거품', group: 'adj' },
  '6': { num: '⑥', name: '문미 거품', group: 'adv' },
  link: { num: '', name: '이어 주는 말', group: 'link' },
  extra: { num: '', name: '덧붙인 말', group: 'extra' },
}

const SLOTS = new Set<string>(Object.keys(SLOT_INFO))

const EXAMPLE = {
  chunks: [
    { text: 'Although the plan seemed simple,', slot: '1', kind: '부사절', ko: '계획은 간단해 보였지만' },
    { text: 'the workers', slot: '2', kind: '명사', ko: '직원들은' },
    { text: 'hired for the project', slot: '2-1', kind: '분사', ko: '그 프로젝트를 위해 고용된' },
    { text: 'found', slot: '4', kind: '일반동사', ko: '알게 되었다' },
    {
      text: 'that the instructions given by the company were confusing',
      slot: '5',
      kind: '명사절(목적어)',
      ko: '회사가 준 설명서가 헷갈린다는 것을',
      inner: [
        { text: 'that', slot: 'link', kind: '접속사', ko: '~라는 것' },
        { text: 'the instructions', slot: '2', kind: '명사', ko: '설명서가' },
        { text: 'given by the company', slot: '2-1', kind: '분사', ko: '회사가 준' },
        { text: 'were', slot: '4', kind: 'be동사', ko: '~였다' },
        { text: 'confusing', slot: '5', kind: '형용사(보어)', ko: '헷갈리는' },
      ],
    },
    { text: '.', slot: '6', kind: '마침표', ko: '' },
  ].filter((c) => c.text !== '.'),
  form: '3형식 S+V+O',
  skeleton: 'The workers found that the instructions were confusing.',
  skeletonKo: '직원들은 설명서가 헷갈린다는 것을 알게 되었다.',
  verbs: ['seemed', 'found', 'were'],
  links: ['although', 'that'],
  reading: ['계획은 간단해 보였지만,', '그 프로젝트를 위해 고용된 직원들은,', '회사가 준 설명서가 헷갈린다는 것을', '알게 되었다.'],
  traps: ['hired는 앞에 be · have가 없고 뒤에 진짜 동사 found가 있으니 동사가 아니라 「고용된」(분사)이에요.'],
}

/** Gemini에게 보낼 요청 */
export function mapPrompt(sentence: string): string {
  return [
    'You are an English grammar teacher for Korean adult learners. Analyse the sentence with this "sentence map".',
    'Split the sentence, left to right, into chunks that together cover every word in order (punctuation stays attached to the chunk before it). Give each chunk a slot:',
    '"1" = modifier bubble before the subject (adverb, prepositional phrase, adverb clause, to-infinitive, participle clause)',
    '"2" = subject (core noun phrase only; post-modifiers go to "2-1")',
    '"2-1" = adjective bubble right after the subject noun (prepositional phrase, to-infinitive, participle, relative clause, adjective phrase)',
    '"3" = short adverb between subject and verb or inside the verb (never, always, really, probably)',
    '"4" = the finite verb of this clause (with its auxiliaries; be/have + participle stays together)',
    '"5" = object or complement required by the verb (core only; post-modifiers go to "5-1"). A that-clause or wh-clause object is one "5" chunk with "inner".',
    '"5-1" = adjective bubble right after the object/complement noun',
    '"6" = modifier bubble at the end (adverb, prepositional phrase, adverb clause, participle clause, to-infinitive)',
    '"link" = a word joining two clauses (and, but, so, or, because when not inside a bubble, relative pronoun or that at the start of an inner clause)',
    '"extra" = an appositive, parenthetical or other add-on explaining a nearby noun (e.g. ", one from X and one from Y" explaining "etexts"). Put its parts in "inner".',
    'Use "inner" (same chunk format, slots relative to that inner clause) for any chunk that contains its own clause or that you split further. Inner chunks must cover the whole chunk text in order. Nest at most 2 levels.',
    'Two main clauses joined by and/but: give the second clause its own "2", "4", "5" chunks after a "link" chunk.',
    'Write kind, ko, form, skeletonKo, reading, traps, countNote in Korean, short and plain. kind examples: 명사, 대명사, be동사, 일반동사, 조동사+동사원형, 전치사구, to부정사, 분사, 관계사절, 명사절, 부사절, 형용사, 동격.',
    'form: sentence pattern of the main clause like "2형식 S+V+C". skeleton: the main clause with every bubble removed (keep inner skeletons of a that-clause object), skeletonKo: its translation.',
    'verbs: every finite verb in the sentence (main and subordinate), one word or verb group each. links: every word that joins clauses (conjunctions, relative pronouns, that). Do NOT count and/or that only join nouns or phrases. If a that is omitted, say so in countNote.',
    'reading: natural Korean read front to back, one piece per top-level chunk group, like a learner reading in English order.',
    'traps: up to 3 spots a Korean learner would misread (a participle mistaken for a verb, "one" standing for a noun, a hyphenated adjective, etc.). Empty if none.',
    `Example for "Although the plan seemed simple, the workers hired for the project found that the instructions given by the company were confusing.":`,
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
  '① 문두 거품 ② 주어 ②-1 주어 뒤 형용사 거품 ③ 중간 부사 ④ 동사 ⑤ 목적어·보어 ⑤-1 목적어·보어 뒤 거품 ⑥ 문미 거품 칸에 덩어리를 차례로 넣고(표로), ' +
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
    const head = `${'  '.repeat(depth)}${info.num ? `${info.num} ` : ''}${c.kind || info.name}: ${c.text}${c.ko ? ` (${c.ko})` : ''}`
    return [head, ...(c.inner ?? []).flatMap((x) => row(x, depth + 1))]
  }
  const out = m.chunks.flatMap((c) => row(c, 0))
  if (m.skeleton) out.push('', `뼈대${m.form ? `(${m.form})` : ''}: ${m.skeleton}${m.skeletonKo ? ` — ${m.skeletonKo}` : ''}`)
  if (m.verbs.length) out.push(`진짜 동사 ${m.verbs.length}개: ${m.verbs.join(' · ')} / 이어 주는 말 ${m.links.length}개${m.links.length ? `: ${m.links.join(' · ')}` : ''}`)
  if (m.reading.length) out.push(`앞에서부터 읽기: ${m.reading.join(' / ')}`)
  if (m.traps.length) out.push('헷갈리기 쉬운 곳:', ...m.traps.map((t) => `· ${t}`))
  return out.join('\n')
}

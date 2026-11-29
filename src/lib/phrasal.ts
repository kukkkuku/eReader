// 구동사(phrasal verb) 찾기: 문장 속에서 누른 단어가 구동사의 일부인지 알아본다.
//  - gave up → give up, looking forward to → look forward to 처럼 동사 활용형을 원형으로 바꿔 사전과 맞춰 보고
//  - turn the light off · pick it up 처럼 목적어가 사이에 끼어도(분리 가능 구동사) 찾는다.
import { candidates } from './dictionary'
import { IDIOM_RAW } from './idiomData'
import { PHRASAL_RAW } from './phrasalData'

export interface PhrasalEntry {
  /** 사전 표제어(원형), 예: "give up" */
  lemma: string
  verb: string
  /** 동사 뒤에 오는 말들(불변사), 예: ["up"] · ["forward", "to"] */
  rest: string[]
  /** 목적어가 동사와 불변사 사이에 낄 수 있는지 */
  sep: boolean
  ko: string[]
  en: string
  /** 'verb' = 구동사(기본), 'idiom' = because of · in spite of 같은 고정 표현(숙어) */
  kind?: 'verb' | 'idiom'
}

export interface PhrasalMatch {
  entry: PhrasalEntry
  /** 문장에서의 글자 위치(동사 첫 글자 ~ 마지막 불변사 끝). 사이에 낀 목적어도 포함 */
  start: number
  end: number
  /** 문장에서 쓰인 모양 그대로(목적어가 낀 경우 그 말 포함), 예: "turned the light off" */
  display: string
  /** 동사 · 불변사 각각의 자리와 글자 (목적어 제외) */
  parts: { start: number; end: number; text: string }[]
  /** 동사와 불변사가 떨어져 있나 */
  gapped: boolean
}

function parse(): PhrasalEntry[] {
  return PHRASAL_RAW.split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [lemma, sep, ko, en] = line.split('|').map((s) => s.trim())
      const [verb, ...rest] = lemma.split(' ')
      return { lemma, verb, rest, sep: sep === 's', ko: ko.split(',').map((k) => k.trim()), en: en ?? '' }
    })
}

export const PHRASAL_ENTRIES = parse()

// 숙어(고정 표현): 첫 단어로 모아 두고, 문장에서 모양 그대로 이어져 나올 때만 찾는다
const IDIOMS: PhrasalEntry[] = IDIOM_RAW.split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
  .map((line) => {
    const [lemma, , ko, en] = line.split('|').map((x) => x.trim())
    const [verb, ...rest] = lemma.split(' ')
    return { lemma, verb, rest, sep: false, ko: ko.split(',').map((k) => k.trim()), en: en ?? '', kind: 'idiom' as const }
  })
const idiomByFirst = new Map<string, PhrasalEntry[]>()
for (const e of IDIOMS) {
  const list = idiomByFirst.get(e.verb) ?? []
  list.push(e)
  idiomByFirst.set(e.verb, list)
}
for (const list of idiomByFirst.values()) list.sort((a, b) => b.rest.length - a.rest.length)
const byVerb = new Map<string, PhrasalEntry[]>()
for (const e of PHRASAL_ENTRIES) {
  const list = byVerb.get(e.verb) ?? []
  list.push(e)
  byVerb.set(e.verb, list)
}
// 불변사가 긴 것(look forward to)을 먼저 맞춰 보도록
for (const list of byVerb.values()) list.sort((a, b) => b.rest.length - a.rest.length)

// 동사로도 쓰이지만 대개 불변사(up · back · out…)로 쓰이는 말들 → 동사 자리에 오면 의심한다
const PARTICLE_WORDS = new Set(PHRASAL_ENTRIES.flatMap((e) => e.rest))

// 불규칙 동사: 과거 · 과거분사 → 원형
const IRREGULAR: Record<string, string> = {
  was: 'be', were: 'be', been: 'be', is: 'be', are: 'be', am: 'be',
  began: 'begin', begun: 'begin', blew: 'blow', blown: 'blow', broke: 'break', broken: 'break', brought: 'bring',
  built: 'build', bought: 'buy', caught: 'catch', chose: 'choose', chosen: 'choose', came: 'come', did: 'do', done: 'do',
  drew: 'draw', drawn: 'draw', drove: 'drive', driven: 'drive', ate: 'eat', eaten: 'eat', fell: 'fall', fallen: 'fall',
  felt: 'feel', found: 'find', flew: 'fly', flown: 'fly', forgot: 'forget', forgotten: 'forget', got: 'get', gotten: 'get',
  gave: 'give', given: 'give', went: 'go', gone: 'go', grew: 'grow', grown: 'grow', hung: 'hang', had: 'have',
  heard: 'hear', held: 'hold', kept: 'keep', knew: 'know', known: 'know', laid: 'lay', led: 'lead', left: 'leave',
  lent: 'lend', lost: 'lose', made: 'make', meant: 'mean', met: 'meet', paid: 'pay', rode: 'ride', ridden: 'ride',
  rang: 'ring', rung: 'ring', rose: 'rise', risen: 'rise', ran: 'run', said: 'say', saw: 'see', seen: 'see',
  sold: 'sell', sent: 'send', shook: 'shake', shaken: 'shake', sat: 'sit', slept: 'sleep', slid: 'slide', spoke: 'speak',
  spoken: 'speak', spent: 'spend', stood: 'stand', stole: 'steal', stolen: 'steal', stuck: 'stick', swept: 'sweep',
  took: 'take', taken: 'take', taught: 'teach', tore: 'tear', torn: 'tear', told: 'tell', thought: 'think',
  threw: 'throw', thrown: 'throw', understood: 'understand', woke: 'wake', woken: 'wake', wore: 'wear', worn: 'wear',
  won: 'win', wrote: 'write', written: 'write',
}

/** 단어(활용형) → 사전에 동사로 있는 원형 후보들 */
function verbLemmas(lower: string): string[] {
  const out: string[] = []
  const irr = IRREGULAR[lower]
  if (irr && byVerb.has(irr)) out.push(irr)
  for (const c of candidates(lower)) if (byVerb.has(c) && !out.includes(c)) out.push(c)
  return out
}

const OBJECT_PRONOUNS = new Set(['it', 'them', 'him', 'her', 'me', 'us', 'you', 'this', 'that', 'these', 'those', 'everything', 'something', 'someone', 'anything', 'one', 'all'])
const DETERMINERS = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'some', 'any', 'all', 'each', 'every', 'no'])

interface Tok {
  lower: string
  start: number
  end: number
}

function tokenize(sentence: string): Tok[] {
  const toks: Tok[] = []
  const re = /[A-Za-z]+(?:['’][A-Za-z]+)*/g
  let m: RegExpExecArray | null
  while ((m = re.exec(sentence))) toks.push({ lower: m[0].toLowerCase().replace(/’/g, "'"), start: m.index, end: m.index + m[0].length })
  return toks
}

/** 두 단어 사이가 공백뿐인지(쉼표 · 마침표가 끼면 같은 구가 아니다) */
const adjacent = (s: string, a: Tok, b: Tok) => /^\s+$/.test(s.slice(a.end, b.start))

/**
 * 문장에서 글자 위치 charIndex의 단어가 속한 구동사를 찾는다. 없으면 null.
 * 구동사가 여러 개 겹치면 더 긴 것(look forward to)을 우선한다.
 */
export function findPhrasal(sentence: string, charIndex: number): PhrasalMatch | null {
  const toks = tokenize(sentence)
  const t = toks.findIndex((k) => charIndex >= k.start && charIndex < k.end)
  if (t < 0) return null
  let best: { m: PhrasalMatch; score: number } | null = null

  for (let i = Math.max(0, t - 7); i <= t; i++) {
    for (const lemma of verbLemmas(toks[i].lower)) {
      for (const e of byVerb.get(lemma) ?? []) {
        // 1) 붙어 있는 경우: 동사 바로 뒤에 불변사들이 이어진다
        const idx: number[] = [i]
        let ok = true
        for (let k = 0; k < e.rest.length; k++) {
          const j = i + 1 + k
          if (j >= toks.length || toks[j].lower !== e.rest[k] || !adjacent(sentence, toks[j - 1], toks[j])) {
            ok = false
            break
          }
          idx.push(j)
        }
        let gapped = false
        // 2) 떨어져 있는 경우: 두 단어 구동사(동사 + 불변사 하나)이고 분리 가능하면 목적어(대명사 · 한정사+명사)가 사이에 낄 수 있다
        if (!ok && e.sep && e.rest.length === 1) {
          for (let g = 1; g <= 3 && i + g + 1 < toks.length; g++) {
            const gap = toks.slice(i + 1, i + 1 + g)
            const part = toks[i + 1 + g]
            if (part.lower !== e.rest[0]) continue
            const chain = [toks[i], ...gap, part].every((x, n, arr) => n === 0 || adjacent(sentence, arr[n - 1], x))
            // 목적어 모양: 대명사 한 단어(it · them…) · 사람 이름 한 단어(Tom), 또는 한정사로 시작하는 2~3단어(the light · my old phone)
            const isName = /^[A-Z]/.test(sentence[gap[0].start]) && gap[0].start > 0
            const okGap = g === 1 ? OBJECT_PRONOUNS.has(gap[0].lower) || isName : DETERMINERS.has(gap[0].lower)
            if (chain && okGap) {
              idx.length = 0
              idx.push(i, i + 1 + g)
              gapped = true
              ok = true
              break
            }
          }
        }
        if (!ok || !idx.includes(t)) continue
        const first = toks[idx[0]]
        const last = toks[idx[idx.length - 1]]
        const parts = idx.map((n) => ({ start: toks[n].start, end: toks[n].end, text: sentence.slice(toks[n].start, toks[n].end) }))
        const m: PhrasalMatch = { entry: e, start: first.start, end: last.end, display: sentence.slice(first.start, last.end), parts, gapped }
        // 긴 구동사 > 붙은 것 > 짧은 간격
        // (put it back up 에서 back up 보다 put … back 이 맞다: 불변사로도 쓰는 단어가 동사 자리에 오면 점수를 낮춘다)
        const score = e.rest.length * 100 + (gapped ? 0 : 10) - (PARTICLE_WORDS.has(toks[i].lower) ? 50 : 0) - (last.end - first.start) / 1000
        if (!best || score > best.score) best = { m, score }
      }
    }
  }

  // 숙어: because of · in spite of … 모양 그대로 이어진 것. 구동사와 겹치면 더 긴 쪽을 쓴다(같으면 구동사)
  let idiom: PhrasalMatch | null = null
  for (let i = Math.max(0, t - 6); i <= t; i++) {
    for (const e of idiomByFirst.get(toks[i].lower) ?? []) {
      const idx = [i]
      let ok = true
      for (let k = 0; k < e.rest.length; k++) {
        const j = i + 1 + k
        if (j >= toks.length || toks[j].lower !== e.rest[k] || !adjacent(sentence, toks[j - 1], toks[j])) {
          ok = false
          break
        }
        idx.push(j)
      }
      if (!ok || i + e.rest.length < t) continue
      const first = toks[i]
      const last = toks[i + e.rest.length]
      const parts = idx.map((n) => ({ start: toks[n].start, end: toks[n].end, text: sentence.slice(toks[n].start, toks[n].end) }))
      const m: PhrasalMatch = { entry: e, start: first.start, end: last.end, display: sentence.slice(first.start, last.end), parts, gapped: false }
      if (!idiom || e.rest.length > idiom.entry.rest.length) idiom = m
    }
  }
  if (idiom && (!best || idiom.entry.rest.length > best.m.entry.rest.length)) return idiom
  return best?.m ?? null
}

/**
 * 사용자가 고른 글(sentence 안의 start~end)이 내장 구동사 · 숙어와 맞는지 본다.
 * 고른 글과 겹치는 부분이 고른 글의 60% 이상이고, 찾은 표현의 80% 이상이 고른 글 안에 있어야 한다(전혀 다른 표현이 우연히 걸리는 것을 막는다).
 */
export function matchSelection(sentence: string, start: number, end: number): PhrasalMatch | null {
  const len = Math.max(1, end - start)
  let best: { m: PhrasalMatch; overlap: number } | null = null
  for (const t of tokenize(sentence)) {
    if (t.end <= start || t.start >= end) continue
    const m = findPhrasal(sentence, t.start)
    if (!m) continue
    const overlap = Math.max(0, Math.min(end, m.end) - Math.max(start, m.start))
    if (overlap / len < 0.6 || overlap / Math.max(1, m.end - m.start) < 0.8) continue
    if (!best || overlap > best.overlap) best = { m, overlap }
  }
  return best?.m ?? null
}

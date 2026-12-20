// 유튜브 대본의 시각(cues)과 책의 문장을 잇는다: 문장마다 영상의 시작 시각을 알아내고,
// 영상의 지금 시각으로 지금 문장을 찾는다. 책 본문은 대본 줄을 이어 만든 것이라 단어 순서가 같다(문단 · 문장 나눔만 다름).
import type { Sentence } from './listen'

export type Cue = [number, string]

/** 본문의 단어 하나: 문단 · 글자 위치 · 영상 시각 · 대본 줄 번호 */
export interface CueWord {
  para: number
  start: number
  end: number
  t: number
  cue: number
}

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu
const norm = (w: string) => w.toLowerCase().replace(/’/g, "'")

/** 본문 단어마다 영상 시각을 붙인다. 대본 줄 안에서는 단어 순서대로 시각을 나눠 준다 */
export function alignWords(texts: string[], cues: Cue[]): CueWord[] {
  const cw: { w: string; t: number; cue: number }[] = []
  cues.forEach(([t, text], i) => {
    const ws = text.match(WORD) ?? []
    const next = cues[i + 1]?.[0] ?? t + Math.max(2, ws.length * 0.4)
    const span = Math.max(0, next - t)
    ws.forEach((w, k) => cw.push({ w: norm(w), t: t + (span * k) / ws.length, cue: i }))
  })
  const out: CueWord[] = []
  let j = 0
  let hits = 0
  texts.forEach((txt, para) => {
    for (const m of txt.matchAll(WORD)) {
      const w = norm(m[0])
      let hit = -1
      // 본문을 조금 고쳤어도 따라가도록 앞으로 몇 단어까지 찾아본다
      for (let k = j; k < Math.min(cw.length, j + 40); k++) {
        if (cw[k].w === w) {
          hit = k
          break
        }
      }
      if (hit >= 0) {
        j = hit + 1
        hits++
      }
      out.push({ para, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, t: hit >= 0 ? cw[hit].t : -1, cue: hit >= 0 ? cw[hit].cue : -1 })
    }
  })
  // 못 맞춘 단어는 바로 앞 단어의 시각을 쓴다
  let lastT = 0
  let lastCue = 0
  for (const o of out) {
    if (o.t < 0) {
      o.t = lastT
      o.cue = lastCue
    } else {
      lastT = o.t
      lastCue = o.cue
    }
  }
  // 맞춘 단어가 너무 적으면(다른 글로 바꾼 경우) 쓰지 않는다
  return hits >= Math.max(1, out.length * 0.6) ? out : []
}

/** 문장 하나의 평균 단어 수가 이보다 많으면 문장 부호가 없는 자동 자막으로 보고 대본 줄로 나눈다 */
const LONG = 30

export function avgWords(sentences: Sentence[]): number {
  if (!sentences.length) return 0
  return sentences.reduce((n, s) => n + s.text.split(/\s+/).length, 0) / sentences.length
}

/** 자동 자막(문장 부호가 거의 없음)용 문장 나눔: 대본 줄 경계에서, 너무 짧지도 길지도 않게 */
export function cueSentences(texts: string[], words: CueWord[]): Sentence[] {
  const out: Sentence[] = []
  let cur: CueWord[] = []
  const flush = () => {
    if (!cur.length) return
    const a = cur[0]
    const b = cur[cur.length - 1]
    out.push({ para: a.para, start: a.start, end: b.end, text: texts[a.para].slice(a.start, b.end).replace(/\s+/g, ' ') })
    cur = []
  }
  for (const w of words) {
    const prev = cur[cur.length - 1]
    if (prev && (prev.para !== w.para || (prev.cue !== w.cue && cur.length >= 8) || cur.length >= 28)) flush()
    cur.push(w)
    // 문장 부호가 있으면 거기서 끝낸다
    const after = texts[w.para].slice(w.end, w.end + 3)
    if (/^["”’')\]]*[.!?]/.test(after) && cur.length >= 3) flush()
  }
  flush()
  return out
}

export function needsCueSentences(sentences: Sentence[]): boolean {
  return avgWords(sentences) > LONG
}

/** 문장마다 시작 시각(초). 문장 안에 맞춘 단어가 없으면 앞 문장의 시각 */
export function sentenceTimes(sentences: Sentence[], words: CueWord[]): number[] {
  const times: number[] = []
  let w = 0
  let last = 0
  for (const s of sentences) {
    while (w < words.length && (words[w].para < s.para || (words[w].para === s.para && words[w].end <= s.start))) w++
    const hit = words[w]
    if (hit && hit.para === s.para && hit.start < s.end) last = hit.t
    times.push(last)
  }
  return times
}

/** 영상 시각 t에 들리는 문장 번호(시작 시각이 t 이하인 마지막 문장) */
export function sentenceAt(times: number[], t: number): number {
  let lo = 0
  let hi = times.length - 1
  let ans = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t + 0.05) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

/** 문장이 끝나는 시각(다음 문장의 시작). 마지막 문장은 끝을 모르니 Infinity */
export function sentenceEnd(times: number[], i: number): number {
  for (let k = i + 1; k < times.length; k++) if (times[k] > times[i]) return times[k]
  return Infinity
}

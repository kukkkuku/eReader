// 듣기: 책 본문을 기기에 들어 있는 영어 음성(speechSynthesis)으로 한 문장씩 읽어 준다. 서버 · 키 · 요금이 없다.
// 아이폰은 긴 글을 한 번에 읽히면 중간에 끊기고, 화면을 끄면 멈추므로 문장 단위(긴 문장은 쉼표 단위로 더 잘게)로 이어 읽는다.

export interface Sentence {
  para: number
  start: number
  end: number
  text: string
}

const ABBR = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Mt|Jr|Sr|vs|etc|No|Inc|Ltd|Co|U\.S|e\.g|i\.e)\.$/

/** 문단 글들(화면에 그려진 글 그대로)을 문장으로 나눈다. start/end는 그 문단 글 안의 글자 위치 */
export function buildSentences(texts: string[]): Sentence[] {
  const out: Sentence[] = []
  texts.forEach((t, para) => {
    if (!t) return
    const re = /[.!?…]+["”’')\]]*(?=\s|$)|\n+/g
    let from = 0
    const push = (a: number, b: number) => {
      // 앞뒤 공백을 뺀 자리
      let s = a
      let e = b
      while (s < e && /\s/.test(t[s])) s++
      while (e > s && /\s/.test(t[e - 1])) e--
      if (e > s && /[\p{L}\p{N}]/u.test(t.slice(s, e))) out.push({ para, start: s, end: e, text: t.slice(s, e).replace(/\s+/g, ' ') })
    }
    let m: RegExpExecArray | null
    while ((m = re.exec(t))) {
      const end = m.index + m[0].length
      if (m[0][0] !== '\n' && ABBR.test(t.slice(Math.max(0, from), end).trimEnd())) continue // Mr. 같은 줄임말 뒤에서는 나누지 않는다
      push(from, end)
      from = end
    }
    push(from, t.length)
  })
  return out
}

/** 긴 문장을 쉼표 · 세미콜론 · 콜론 단위로 나눈다(아이폰이 긴 글을 읽다 끊는 일을 피함) */
export function chunkText(text: string, max = 170): string[] {
  if (text.length <= max) return [text]
  const parts = text.split(/(?<=[,;:—–])\s+/)
  const out: string[] = []
  let cur = ''
  for (const p of parts) {
    if (cur && (cur + ' ' + p).length > max) {
      out.push(cur)
      cur = p
    } else cur = cur ? `${cur} ${p}` : p
  }
  if (cur) out.push(cur)
  // 그래도 긴 조각은 공백 기준으로 자른다
  return out.flatMap((c) => {
    if (c.length <= max * 1.5) return [c]
    const w = c.split(' ')
    const r: string[] = []
    let x = ''
    for (const k of w) {
      if (x && (x + ' ' + k).length > max) {
        r.push(x)
        x = k
      } else x = x ? `${x} ${k}` : k
    }
    if (x) r.push(x)
    return r
  })
}

const hasSynth = () => typeof window !== 'undefined' && 'speechSynthesis' in window
export const listenSupported = hasSynth

const NOVELTY = new Set(['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Good News', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox', 'Fred', 'Junior', 'Ralph', 'Kathy', 'Hysterical', 'Deranged', 'Pipe Organ'])
const REGION: Record<string, string> = { 'en-US': '미국', 'en-GB': '영국', 'en-AU': '호주', 'en-IN': '인도', 'en-IE': '아일랜드', 'en-ZA': '남아공', 'en-CA': '캐나다', 'en-NZ': '뉴질랜드' }

export interface VoiceInfo {
  uri: string
  name: string
  region: string
  hq: boolean
}

/** 이 기기의 영어 음성(장난감 음성은 뺀다). 고품질(Enhanced · Premium)과 미국 영어를 앞에 */
export function englishVoices(): VoiceInfo[] {
  if (!hasSynth()) return []
  const list = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('en') && !NOVELTY.has(v.name.split(' (')[0]))
    .map((v) => ({
      uri: v.voiceURI,
      name: v.name.replace(/\s*\((Enhanced|Premium|고품질|향상됨|프리미엄)\)/i, '').replace(/\s*\([^)]*\)$/, '').trim() || v.name,
      region: REGION[v.lang.replace('_', '-')] ?? v.lang,
      hq: /enhanced|premium|고품질|향상|프리미엄|siri|neural|natural/i.test(v.name),
      us: v.lang.replace('_', '-') === 'en-US',
    }))
  list.sort((a, b) => Number(b.hq) - Number(a.hq) || Number(b.us) - Number(a.us) || a.name.localeCompare(b.name))
  const seen = new Set<string>()
  return list
    .filter((v) => (seen.has(v.uri) ? false : (seen.add(v.uri), true)))
    .slice(0, 14)
    .map(({ uri, name, region, hq }) => ({ uri, name, region, hq }))
}

let token = 0

/** 읽던 소리를 멈춘다(이어서 오는 신호는 무시된다) */
export function stopSpeaking(): void {
  token++
  if (hasSynth()) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* 무시 */
    }
  }
}

const REASONS: Record<string, string> = {
  'not-allowed': '브라우저가 소리 재생을 허락하지 않았어요',
  'synthesis-failed': '음성을 만들지 못했어요',
  'synthesis-unavailable': '이 기기에 영어 음성이 없어요',
  'language-unavailable': '영어 음성이 설치돼 있지 않아요',
  'voice-unavailable': '영어 음성을 쓸 수 없어요',
  'audio-busy': '다른 소리가 재생 중이에요',
  'audio-hardware': '오디오 장치 문제예요',
}

/**
 * 한 문장을 읽는다. 끝까지 읽으면 onEnd, 소리가 나지 않으면 onError.
 * 사용자가 누른 처리 안에서 바로 불러야 아이폰이 허락한다(읽는 중이 아니면 기다리지 않고 바로 시작).
 */
export function speakSentence(text: string, o: { rate: number; voiceURI?: string }, h: { onEnd: () => void; onError: (why: string) => void }): void {
  if (!hasSynth()) {
    h.onError('이 브라우저에는 기기 음성 기능이 없어요')
    return
  }
  const synth = window.speechSynthesis
  const my = ++token
  const chunks = chunkText(text)
  let i = 0
  let started = false
  const watch = window.setTimeout(() => {
    if (my === token && !started) {
      token++
      try {
        synth.cancel()
      } catch {
        /* 무시 */
      }
      h.onError('소리가 시작되지 않았어요(볼륨 · 무음 스위치를 확인해 보세요)')
    }
  }, 3500)
  const next = () => {
    if (my !== token) return
    if (i >= chunks.length) {
      window.clearTimeout(watch)
      h.onEnd()
      return
    }
    const u = new SpeechSynthesisUtterance(chunks[i++])
    u.lang = 'en-US'
    u.rate = o.rate
    const v = o.voiceURI ? synth.getVoices().find((x) => x.voiceURI === o.voiceURI) : undefined
    if (v) {
      u.voice = v
      u.lang = v.lang
    }
    u.onstart = () => {
      started = true
    }
    u.onend = () => next()
    u.onerror = (e) => {
      if (my !== token || e.error === 'interrupted' || e.error === 'canceled') return
      window.clearTimeout(watch)
      token++
      h.onError(REASONS[e.error] ?? `오류(${e.error})`)
    }
    try {
      synth.speak(u)
      if (synth.paused) synth.resume()
    } catch (err) {
      window.clearTimeout(watch)
      token++
      h.onError((err as Error).message || '알 수 없는 오류')
    }
  }
  if (synth.speaking || synth.pending) {
    synth.cancel()
    window.setTimeout(next, 90) // 막 취소한 직후에 바로 읽히면 아이폰이 버리는 일이 있다
  } else next()
}
